
require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    Events,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder
} = require('discord.js');

const {
    createGame,
    joinGame,
    startGame,
    getGame,
    removeGame,
    playCards,
    chooseColor,
    drawPenalty,
    drawCard,
    passTurn,
    callUno,
    catchUno
} = require('./game/manager');

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

const selectedCards = new Map();
const boardMessages = new Map();

const colorNames = {
    red: 'Vermelho',
    blue: 'Azul',
    green: 'Verde',
    yellow: 'Amarelo',
    wild: 'Coringa'
};

const colorEmojis = {
    red: '🔴',
    blue: '🔵',
    green: '🟢',
    yellow: '🟡',
    wild: '⚫'
};

const cardNames = {
    skip: 'Bloquear',
    reverse: 'Inverter',
    draw2: '+2',
    draw4: '+4',
    wild: 'Coringa'
};

function cardLabel(card) {
    if (!card) return 'Nenhuma';

    const color = colorEmojis[card.color] || '';
    const name = cardNames[card.value] || card.value;

    return `${color} ${name}`;
}

function createHandEmbed(game, playerId) {
    const player = game.players.find(p => p.id === playerId);

    if (!player) {
        return new EmbedBuilder()
            .setTitle('Suas cartas')
            .setDescription('Você não está nesta partida.');
    }

    const description = player.hand.length
        ? player.hand.map((card, index) =>
            `**${index + 1}.** ${cardLabel(card)}`
        ).join('\n')
        : 'Você não possui cartas.';

    return new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle('Suas cartas')
        .setDescription(description)
        .setFooter({
            text: `Total: ${player.hand.length} cartas`
        });
}

function createHandComponents(game, playerId) {
    const player = game.players.find(p => p.id === playerId);

    if (!player || player.hand.length === 0) {
        return [];
    }

    const options = player.hand.slice(0, 25).map((card, index) => ({
        label: `${cardNames[card.value] || card.value} (${colorNames[card.color] || card.color})`,
        description: `Carta ${index + 1}`,
        value: String(card.id)
    }));

    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('uno_select_cards')
        .setPlaceholder('Selecione as cartas que deseja jogar')
        .setMinValues(1)
        .setMaxValues(options.length)
        .addOptions(options);

    const selectRow = new ActionRowBuilder()
        .addComponents(selectMenu);

    const confirmButton = new ButtonBuilder()
        .setCustomId('uno_confirm_play')
        .setLabel('Jogar cartas selecionadas')
        .setStyle(ButtonStyle.Success);

    const confirmRow = new ActionRowBuilder()
        .addComponents(confirmButton);

    return [selectRow, confirmRow];
}

function createColorComponents() {
    const row = new ActionRowBuilder();

    row.addComponents(
        new ButtonBuilder()
            .setCustomId('uno_choose_red')
            .setLabel('Vermelho')
            .setStyle(ButtonStyle.Danger),

        new ButtonBuilder()
            .setCustomId('uno_choose_blue')
            .setLabel('Azul')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId('uno_choose_green')
            .setLabel('Verde')
            .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
            .setCustomId('uno_choose_yellow')
            .setLabel('Amarelo')
            .setStyle(ButtonStyle.Secondary)
    );

    return [row];
}

function createEndConfirmationComponents() {
    const row = new ActionRowBuilder();

    row.addComponents(
        new ButtonBuilder()
            .setCustomId('uno_end_confirm')
            .setLabel('Confirmar encerramento')
            .setStyle(ButtonStyle.Danger),

        new ButtonBuilder()
            .setCustomId('uno_end_cancel')
            .setLabel('Cancelar')
            .setStyle(ButtonStyle.Secondary)
    );

    return [row];
}

function createBoardEmbed(game, message = '') {
    const currentPlayer = game.players[game.currentPlayer];
    const topCard = game.discardPile[game.discardPile.length - 1];

    const playersDescription = game.players.map((player, index) => {
        const marker = game.started && index === game.currentPlayer
            ? '➡️ '
            : '';

        return `${marker}<@${player.id}> — ${player.hand.length} cartas`;
    }).join('\n');

    const embed = new EmbedBuilder()
        .setColor(0xF1C40F)
        .setTitle('UNO Arena')
        .setDescription(
            `**Carta da mesa:** ${topCard ? cardLabel(topCard) : 'Aguardando início'}\n\n` +
            `**Vez de:** ${game.started && currentPlayer ? `<@${currentPlayer.id}>` : 'Aguardando início da partida'}\n\n` +
            `**Jogadores:**\n${playersDescription || 'Nenhum jogador'}`
        );

    if (!game.started) {
        embed.addFields({
            name: 'Status',
            value: 'Aguardando o anfitrião iniciar a partida com `/uno iniciar`.'
        });
    }

    if (game.pendingPenalty) {
        embed.addFields({
            name: 'Penalidade acumulada',
            value: `${game.pendingPenalty.amount} cartas (${game.pendingPenalty.type})`
        });
    }

    if (game.unoPending) {
        embed.addFields({
            name: 'Atenção!',
            value: `<@${game.unoPending}> está com uma carta e pode ser acusado de esquecer o UNO!`
        });
    }

    if (message) {
        embed.addFields({
            name: 'Última ação',
            value: message
        });
    }

    return embed;
}

function createBoardComponents(game) {
    if (!game.started) {
        return [];
    }

    const rows = [];
    const firstRow = new ActionRowBuilder();

    firstRow.addComponents(
        new ButtonBuilder()
            .setCustomId('uno_view_hand')
            .setLabel('Ver minhas cartas')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId(
                game.pendingPenalty
                    ? 'uno_draw_penalty'
                    : game.drawnCard
                        ? 'uno_pass_turn'
                        : 'uno_draw_card'
            )
            .setLabel(
                game.pendingPenalty
                    ? 'Comprar penalidade'
                    : game.drawnCard
                        ? 'Passar a vez'
                        : 'Comprar carta'
            )
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('uno_call')
            .setLabel('UNO!')
            .setStyle(ButtonStyle.Success)
    );

    rows.push(firstRow);

    if (game.unoPending) {
        const secondRow = new ActionRowBuilder();

        secondRow.addComponents(
            new ButtonBuilder()
                .setCustomId('uno_catch')
                .setLabel('Acusar quem esqueceu UNO')
                .setStyle(ButtonStyle.Danger)
        );

        rows.push(secondRow);
    }

    return rows;
}

// SALVAR A MENSAGEM PRINCIPAL DA MESA

async function saveBoardMessage(interaction) {
    try {
        const message = await interaction.fetchReply();
        boardMessages.set(interaction.channelId, message);
        return message;
    } catch (error) {
        console.error('Não foi possível salvar a mensagem da mesa:', error);
        return null;
    }
}

// ATUALIZAR A MENSAGEM EXISTENTE DA MESA

async function sendBoard(channel, game, message = '') {
    const payload = {
        embeds: [createBoardEmbed(game, message)],
        components: createBoardComponents(game)
    };

    const existingMessage = boardMessages.get(channel.id);

    if (existingMessage) {
        try {
            await existingMessage.edit(payload);
            return existingMessage;
        } catch (error) {
            console.log('Mensagem anterior não encontrada. Criando uma nova.');
            boardMessages.delete(channel.id);
        }
    }

    const newMessage = await channel.send(payload);

    boardMessages.set(channel.id, newMessage);

    return newMessage;
}

client.once(Events.ClientReady, readyClient => {
    console.log(`Bot conectado como ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async interaction => {
    try {
        // COMANDOS SLASH

        if (interaction.isChatInputCommand()) {
            if (interaction.commandName !== 'uno') return;

            const subcommand = interaction.options.getSubcommand();
            const channelId = interaction.channelId;
            const userId = interaction.user.id;

            // CRIAR MESA

            if (subcommand === 'criar') {
                if (getGame(channelId)) {
                    return interaction.reply({
                        content: 'Já existe uma mesa de UNO neste canal.',
                        ephemeral: true
                    });
                }

                const game = createGame(
                    interaction.guildId,
                    channelId,
                    userId
                );

                if (!game) {
                    return interaction.reply({
                        content: 'Não foi possível criar a mesa.',
                        ephemeral: true
                    });
                }

                await interaction.reply({
                    content: 'Mesa de UNO criada! Outros jogadores podem entrar usando `/uno entrar`.',
                    embeds: [createBoardEmbed(game)],
                    components: createBoardComponents(game)
                });

                await saveBoardMessage(interaction);
                return;
            }

            // ENTRAR NA MESA

            if (subcommand === 'entrar') {
                const game = getGame(channelId);

                if (!game) {
                    return interaction.reply({
                        content: 'Não existe uma mesa neste canal.',
                        ephemeral: true
                    });
                }

                const result = joinGame(channelId, userId);

                if (!result) {
                    return interaction.reply({
                        content: 'Não foi possível entrar. A partida pode já ter começado, você já está nela ou a mesa está cheia.',
                        ephemeral: true
                    });
                }

                await interaction.reply({
                    content: 'Você entrou na mesa!',
                    ephemeral: true
                });

                await sendBoard(
                    interaction.channel,
                    game,
                    `<@${userId}> entrou na mesa.`
                );

                return;
            }

            // INICIAR PARTIDA

            if (subcommand === 'iniciar') {
                const game = getGame(channelId);

                if (!game) {
                    return interaction.reply({
                        content: 'Não existe uma mesa neste canal.',
                        ephemeral: true
                    });
                }

                if (game.hostId !== userId) {
                    return interaction.reply({
                        content: 'Somente quem criou a mesa pode iniciar a partida.',
                        ephemeral: true
                    });
                }

                const result = startGame(channelId);

                if (!result) {
                    return interaction.reply({
                        content: 'Não foi possível iniciar. São necessários pelo menos 2 jogadores.',
                        ephemeral: true
                    });
                }

                await interaction.reply({
                    content: 'A partida começou!',
                    embeds: [createBoardEmbed(game)],
                    components: createBoardComponents(game)
                });

                await saveBoardMessage(interaction);
                return;
            }

            // VISUALIZAR MESA

            if (subcommand === 'mesa') {
                const game = getGame(channelId);

                if (!game) {
                    return interaction.reply({
                        content: 'Não existe uma mesa neste canal.',
                        ephemeral: true
                    });
                }

                return interaction.reply({
                    embeds: [createBoardEmbed(game)],
                    components: createBoardComponents(game),
                    ephemeral: true
                });
            }

            // ENCERRAR MESA ANTES DA PARTIDA

            if (subcommand === 'sair') {
                const game = getGame(channelId);

                if (!game) {
                    return interaction.reply({
                        content: 'Não existe uma mesa neste canal.',
                        ephemeral: true
                    });
                }

                if (game.hostId !== userId) {
                    return interaction.reply({
                        content: 'Somente quem criou a mesa pode encerrar a mesa.',
                        ephemeral: true
                    });
                }

                if (game.started) {
                    return interaction.reply({
                        content: 'A partida já começou. Use `/uno encerrar` para solicitar o encerramento.',
                        ephemeral: true
                    });
                }

                removeGame(channelId);
                boardMessages.delete(channelId);

                return interaction.reply({
                    content: 'A mesa foi encerrada.'
                });
            }

            // SOLICITAR ENCERRAMENTO

            if (subcommand === 'encerrar') {
                const game = getGame(channelId);

                if (!game) {
                    return interaction.reply({
                        content: 'Não existe uma partida ativa neste canal.',
                        ephemeral: true
                    });
                }

                if (game.hostId !== userId) {
                    return interaction.reply({
                        content: 'Somente quem criou a mesa pode encerrar a partida.',
                        ephemeral: true
                    });
                }

                return interaction.reply({
                    content:
                        '⚠️ **Tem certeza de que deseja encerrar esta partida?**\n\n' +
                        'Todos os jogadores serão retirados da partida e o jogo não poderá ser continuado.',
                    components: createEndConfirmationComponents(),
                    ephemeral: true
                });
            }
        }

        // BOTÕES E MENUS

        if (!interaction.isButton() && !interaction.isStringSelectMenu()) {
            return;
        }

        const channelId = interaction.channelId;
        const userId = interaction.user.id;

        // RECUPERAR A REFERÊNCIA DA MESA QUANDO UM BOTÃO PÚBLICO FOR USADO

        const boardButtonIds = [
            'uno_view_hand',
            'uno_draw_card',
            'uno_pass_turn',
            'uno_draw_penalty',
            'uno_call',
            'uno_catch'
        ];

        if (
            interaction.isButton() &&
            boardButtonIds.includes(interaction.customId)
        ) {
            boardMessages.set(channelId, interaction.message);
        }

        const game = getGame(channelId);

        if (!game) {
            return interaction.reply({
                content: 'Não existe uma partida ativa neste canal.',
                ephemeral: true
            });
        }

        // CONFIRMAR ENCERRAMENTO

        if (interaction.customId === 'uno_end_confirm') {
            if (game.hostId !== userId) {
                return interaction.reply({
                    content: 'Somente quem criou a mesa pode confirmar o encerramento.',
                    ephemeral: true
                });
            }

            removeGame(channelId);
            boardMessages.delete(channelId);

            for (const player of game.players) {
                selectedCards.delete(player.id);
            }

            await interaction.update({
                content: 'A partida foi encerrada com sucesso.',
                components: []
            });

            await interaction.channel.send({
                content: `🛑 **A partida de UNO foi encerrada por <@${userId}>.**`
            });

            return;
        }

        // CANCELAR ENCERRAMENTO

        if (interaction.customId === 'uno_end_cancel') {
            if (game.hostId !== userId) {
                return interaction.reply({
                    content: 'Somente quem criou a mesa pode cancelar este encerramento.',
                    ephemeral: true
                });
            }

            return interaction.update({
                content: 'Encerramento cancelado. A partida continua normalmente.',
                components: []
            });
        }

        // VER CARTAS

        if (interaction.customId === 'uno_view_hand') {
            const player = game.players.find(p => p.id === userId);

            if (!player) {
                return interaction.reply({
                    content: 'Você não está nesta partida.',
                    ephemeral: true
                });
            }

            return interaction.reply({
                embeds: [createHandEmbed(game, userId)],
                components: createHandComponents(game, userId),
                ephemeral: true
            });
        }

        // SELECIONAR CARTAS

        if (interaction.customId === 'uno_select_cards') {
            const player = game.players.find(p => p.id === userId);

            if (!player) {
                return interaction.reply({
                    content: 'Você não está nesta partida.',
                    ephemeral: true
                });
            }

            selectedCards.set(userId, interaction.values);

            return interaction.update({
                content: 'Cartas selecionadas. Clique em **Jogar cartas selecionadas** para confirmar.',
                embeds: interaction.message.embeds,
                components: interaction.message.components
            });
        }

        // JOGAR CARTAS

        if (interaction.customId === 'uno_confirm_play') {
            const cardIds = selectedCards.get(userId);

            if (!cardIds || cardIds.length === 0) {
                return interaction.reply({
                    content: 'Selecione pelo menos uma carta primeiro.',
                    ephemeral: true
                });
            }

            const player = game.players.find(p => p.id === userId);

            if (!player) {
                return interaction.reply({
                    content: 'Você não está nesta partida.',
                    ephemeral: true
                });
            }

            const numericCardIds = cardIds.map(Number);

            const result = playCards(
                channelId,
                userId,
                numericCardIds,
                'red'
            );

            selectedCards.delete(userId);

            if (!result || result.error) {
                return interaction.reply({
                    content: result?.error || 'Não foi possível jogar essas cartas. Confira se é sua vez e se as cartas podem ser jogadas juntas.',
                    ephemeral: true
                });
            }

            if (result.winner) {
                await interaction.reply({
                    content: `🏆 <@${userId}> venceu a partida!`,
                    embeds: [createBoardEmbed(game, 'Partida encerrada!')],
                    components: []
                });

                await sendBoard(
                    interaction.channel,
                    game,
                    `🏆 <@${userId}> venceu a partida!`
                );

                return;
            }

            if (game.pendingWild) {
                return interaction.reply({
                    content: 'Escolha a cor que deseja definir:',
                    components: createColorComponents(),
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: 'Cartas jogadas com sucesso!',
                ephemeral: true
            });

            await sendBoard(
                interaction.channel,
                game,
                'Cartas jogadas!'
            );

            return;
        }

        // ESCOLHER COR DO CORINGA

        if (interaction.customId.startsWith('uno_choose_')) {
            const color = interaction.customId.replace('uno_choose_', '');

            const result = chooseColor(channelId, userId, color);

            if (!result) {
                return interaction.reply({
                    content: 'Não foi possível escolher essa cor. Talvez outro jogador tenha usado o coringa.',
                    ephemeral: true
                });
            }

            await interaction.update({
                content: `A cor escolhida foi ${colorNames[color]}.`,
                components: []
            });

            await sendBoard(
                interaction.channel,
                game,
                `A cor mudou para ${colorNames[color]}.`
            );

            return;
        }

        // COMPRAR CARTA

        if (interaction.customId === 'uno_draw_card') {
            const result = drawCard(channelId, userId);

            if (!result) {
                return interaction.reply({
                    content: 'Não foi possível comprar uma carta. Confira se é sua vez.',
                    ephemeral: true
                });
            }

            // ATUALIZA A MESA PARA TROCAR "COMPRAR CARTA" POR "PASSAR A VEZ"

            await interaction.reply({
                content: 'Você comprou uma carta. Veja sua mão para decidir se pode jogá-la ou passar a vez.',
                embeds: [createHandEmbed(game, userId)],
                components: createHandComponents(game, userId),
                ephemeral: true
            });

            await sendBoard(
                interaction.channel,
                game,
                `<@${userId}> comprou uma carta.`
            );

            return;
        }

        // PASSAR A VEZ

        if (interaction.customId === 'uno_pass_turn') {
            const result = passTurn(channelId, userId);

            if (!result) {
                return interaction.reply({
                    content: 'Não foi possível passar a vez. Você precisa comprar uma carta primeiro.',
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: 'Você passou a vez.',
                ephemeral: true
            });

            await sendBoard(
                interaction.channel,
                game,
                `<@${userId}> passou a vez.`
            );

            return;
        }

        // COMPRAR PENALIDADE

        if (interaction.customId === 'uno_draw_penalty') {
            const result = drawPenalty(channelId, userId);

            if (!result) {
                return interaction.reply({
                    content: 'Não foi possível comprar a penalidade. Confira se é sua vez.',
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: `Você comprou ${result.amount} cartas de penalidade.`,
                ephemeral: true
            });

            await sendBoard(
                interaction.channel,
                game,
                'A penalidade foi comprada.'
            );

            return;
        }

        // ANUNCIAR UNO

        if (interaction.customId === 'uno_call') {
            const result = callUno(channelId, userId);

            if (!result) {
                return interaction.reply({
                    content: 'Você não pode anunciar UNO agora.',
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: `📢 <@${userId}> anunciou UNO!`
            });

            await sendBoard(
                interaction.channel,
                game,
                `<@${userId}> anunciou UNO!`
            );

            return;
        }

        // ACUSAR QUEM ESQUECEU UNO

        if (interaction.customId === 'uno_catch') {
            const result = catchUno(channelId, userId);

            if (!result) {
                return interaction.reply({
                    content: 'Não há jogador que possa ser acusado de esquecer o UNO, ou você não pode acusar a si mesmo.',
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: `🚨 <@${result.playerId}> esqueceu de anunciar UNO e recebeu uma penalidade de ${result.amount} cartas!`
            });

            await sendBoard(
                interaction.channel,
                game,
                `<@${result.playerId}> recebeu uma penalidade de ${result.amount} cartas.`
            );

            return;
        }

    } catch (error) {
        console.error('Erro ao processar interação:', error);

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp({
                content: 'Ocorreu um erro ao executar essa ação.',
                ephemeral: true
            });
        }

        return interaction.reply({
            content: 'Ocorreu um erro ao executar essa ação.',
            ephemeral: true
        });
    }
});

client.login(process.env.DISCORD_TOKEN);