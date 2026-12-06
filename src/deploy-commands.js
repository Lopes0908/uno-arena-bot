
require('dotenv').config();

const {
    REST,
    Routes,
    SlashCommandBuilder
} = require('discord.js');

const commands = [
    new SlashCommandBuilder()
        .setName('uno')
        .setDescription('Comandos do UNO Arena')

        .addSubcommand(subcommand =>
            subcommand
                .setName('criar')
                .setDescription('Criar uma nova partida de UNO')
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('entrar')
                .setDescription('Entrar em uma partida')
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('iniciar')
                .setDescription('Iniciar a partida')
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('mesa')
                .setDescription('Visualizar a partida atual')
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('sair')
                .setDescription('Sair da partida')
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('encerrar')
                .setDescription('Encerrar a partida atual')
        )
].map(command => command.toJSON());

const rest = new REST({ version: '10' })
    .setToken(process.env.DISCORD_TOKEN);

async function deployCommands() {
    try {
        console.log('Registrando comandos do UNO Arena...');

        await rest.put(
            Routes.applicationGuildCommands(
                process.env.CLIENT_ID,
                process.env.GUILD_ID
            ),
            { body: commands }
        );

        console.log('Comandos registrados com sucesso!');
    } catch (error) {
        console.error('Erro ao registrar comandos:', error);
    }
}

deployCommands();
