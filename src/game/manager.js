
const {
    createDeck,
    shuffleDeck,
    drawCards
} = require('./deck');

const {
    canPlayCard,
    canPlayTogether,
    getNextPlayer,
    canStackPenalty,
    getPenaltyAmount
} = require('./rules');

const games = new Map();

const VALID_COLORS = ['red', 'blue', 'green', 'yellow'];

function createGame(guildId, channelId, hostId) {
    if (games.has(channelId)) return false;

    const game = {
        guildId,
        channelId,
        hostId,
        players: [
            {
                id: hostId,
                hand: [],
                calledUno: false
            }
        ],
        deck: shuffleDeck(createDeck()),
        discardPile: [],
        currentPlayer: 0,
        direction: 1,
        activeColor: null,
        pendingPenalty: null,
        pendingWild: null,
        drawnCard: null,
        unoPending: null,
        started: false,
        winner: null
    };

    games.set(channelId, game);

    return game;
}

function getGame(channelId) {
    return games.get(channelId);
}

function getCurrentPlayer(game) {
    if (!game || !game.players.length) return null;

    return game.players[game.currentPlayer] || null;
}

function isValidPlayer(game, playerId) {
    return Boolean(
        game &&
        game.players.some(player => player.id === playerId)
    );
}

function isPlayersTurn(game, playerId) {
    const currentPlayer = getCurrentPlayer(game);

    return Boolean(
        currentPlayer &&
        currentPlayer.id === playerId
    );
}

function joinGame(channelId, playerId) {
    const game = getGame(channelId);

    if (!game || game.started || game.winner) return false;
    if (game.players.some(player => player.id === playerId)) return false;
    if (game.players.length >= 10) return false;

    game.players.push({
        id: playerId,
        hand: [],
        calledUno: false
    });

    return true;
}

function startGame(channelId) {
    const game = getGame(channelId);

    if (!game || game.started || game.winner || game.players.length < 2) {
        return false;
    }

    game.started = true;

    for (const player of game.players) {
        player.hand = drawCards(game.deck, 7);
        player.calledUno = false;
    }

    let firstCard;

    do {
        firstCard = drawCards(game.deck, 1)[0];

        if (!firstCard) {
            game.started = false;
            return false;
        }
    } while (
        firstCard.color === 'wild' ||
        !/^\d+$/.test(String(firstCard.value))
    );

    game.discardPile.push(firstCard);
    game.activeColor = firstCard.color;

    game.currentPlayer = 0;
    game.direction = 1;
    game.pendingPenalty = null;
    game.pendingWild = null;
    game.drawnCard = null;
    game.unoPending = null;
    game.winner = null;

    return true;
}

function refillDeck(game) {
    if (game.deck.length > 0) return;
    if (game.discardPile.length <= 1) return;

    const topCard = game.discardPile.pop();

    game.deck = shuffleDeck(game.discardPile);
    game.discardPile = [topCard];
}

function drawFromDeck(game, amount) {
    const cards = [];

    for (let i = 0; i < amount; i++) {
        refillDeck(game);

        if (game.deck.length === 0) break;

        const card = drawCards(game.deck, 1)[0];

        if (card) cards.push(card);
    }

    return cards;
}

function finishIfWinner(game, player) {
    if (player.hand.length !== 0) return false;

    game.winner = player.id;
    game.started = false;
    game.pendingPenalty = null;
    game.pendingWild = null;
    game.drawnCard = null;
    game.unoPending = null;

    return true;
}

function advanceTurn(game, steps = 1) {
    game.currentPlayer = getNextPlayer(
        game.currentPlayer,
        game.direction * steps,
        game.players.length
    );

    game.drawnCard = null;
    game.unoPending = null;
}

function playCards(channelId, playerId, cardIds, chosenColor = null) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;
    if (game.pendingWild) return false;
    if (!isPlayersTurn(game, playerId)) return false;

    const player = getCurrentPlayer(game);

    if (!Array.isArray(cardIds) || cardIds.length === 0) {
        return false;
    }

    if (cardIds.length > player.hand.length) return false;

    const selectedCards = cardIds.map(id =>
        player.hand.find(card => String(card.id) === String(id))
    );

    if (selectedCards.some(card => !card)) return false;

    const selectedIds = selectedCards.map(card => String(card.id));

    if (new Set(selectedIds).size !== selectedIds.length) {
        return false;
    }

    const topCard = game.discardPile[
        game.discardPile.length - 1
    ];

    if (!topCard) return false;

    // Se o jogador comprou uma carta, ela precisa fazer parte da jogada.
    if (game.drawnCard) {
        const includesDrawnCard = selectedCards.some(card =>
            String(card.id) === String(game.drawnCard.id)
        );

        if (!includesDrawnCard) return false;

        if (selectedCards.length === 1) {
            if (!canPlayCard(
                selectedCards[0],
                topCard,
                game.activeColor
            )) {
                return false;
            }
        } else {
            if (!canPlayTogether(
                selectedCards,
                topCard,
                game.activeColor
            )) {
                return false;
            }
        }
    } else if (game.pendingPenalty) {
        if (selectedCards.length !== 1) return false;

        if (!canStackPenalty(
            selectedCards[0],
            game.pendingPenalty
        )) {
            return false;
        }
    } else {
        if (selectedCards.length > 1) {
            if (!canPlayTogether(
                selectedCards,
                topCard,
                game.activeColor
            )) {
                return false;
            }
        } else {
            if (!canPlayCard(
                selectedCards[0],
                topCard,
                game.activeColor
            )) {
                return false;
            }
        }
    }

    const firstCard = selectedCards[0];

    if (firstCard.value === 'draw4') {
        const hasActiveColor = player.hand.some(card =>
            !selectedIds.includes(String(card.id)) &&
            card.color === game.activeColor
        );

        if (hasActiveColor) return false;
    }

    if (
        firstCard.color === 'wild' &&
        !VALID_COLORS.includes(chosenColor)
    ) {
        return false;
    }

    // Remove todas as cartas selecionadas.
    for (const card of selectedCards) {
        const index = player.hand.findIndex(
            handCard => String(handCard.id) === String(card.id)
        );

        if (index === -1) return false;

        player.hand.splice(index, 1);
    }

    // A última carta selecionada determina a cor ativa.
    const playedCard = selectedCards[selectedCards.length - 1];

    game.discardPile.push(playedCard);

    game.activeColor = playedCard.color === 'wild'
        ? chosenColor
        : playedCard.color;

    player.calledUno = false;

    // Como todas as cartas da combinação são do mesmo tipo,
    // o efeito é aplicado apenas uma vez.
    const effect = playedCard.value;

    if (effect === 'reverse') {
        if (game.players.length === 2) {
            advanceTurn(game, 2);
        } else {
            game.direction *= -1;
            advanceTurn(game);
        }
    } else if (effect === 'skip') {
        advanceTurn(game, 2);
    } else if (effect === 'draw2' || effect === 'draw4') {
        const amount = getPenaltyAmount(effect);

        if (!game.pendingPenalty) {
            game.pendingPenalty = {
                type: effect,
                amount
            };
        } else {
            game.pendingPenalty.amount += amount;
        }

        advanceTurn(game);
    } else {
        advanceTurn(game);
    }

    if (effect === 'wild' || effect === 'draw4') {
        game.pendingWild = {
            playerId,
            chosenColor: null
        };
    }

    if (finishIfWinner(game, player)) {
        return {
            success: true,
            winner: player.id
        };
    }

    if (player.hand.length === 1) {
        game.unoPending = player.id;
        player.calledUno = false;
    }

    return {
        success: true,
        effect,
        playedCards: selectedCards,
        winner: null,
        unoPending: game.unoPending
    };
}

function chooseColor(channelId, playerId, color) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;
    if (!game.pendingWild) return false;
    if (game.pendingWild.playerId !== playerId) return false;
    if (!VALID_COLORS.includes(color)) return false;

    game.activeColor = color;
    game.pendingWild = null;

    return true;
}

function drawPenalty(channelId, playerId) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;
    if (!game.pendingPenalty) return false;

    if (game.pendingWild) return false;

    if (!isPlayersTurn(game, playerId)) return false;

    const currentPlayer = getCurrentPlayer(game);
    const amount = game.pendingPenalty.amount;

    const cards = drawFromDeck(game, amount);

    currentPlayer.hand.push(...cards);
    game.pendingPenalty = null;

    advanceTurn(game);

    return {
        success: true,
        amount: cards.length
    };
}

function drawCard(channelId, playerId) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;
    if (game.pendingPenalty || game.pendingWild) return false;
    if (!isPlayersTurn(game, playerId)) return false;

    if (game.drawnCard) return false;

    const currentPlayer = getCurrentPlayer(game);
    const cards = drawFromDeck(game, 1);

    if (cards.length === 0) return false;

    currentPlayer.hand.push(cards[0]);
    game.drawnCard = cards[0];

    return {
        success: true,
        cards
    };
}

function passTurn(channelId, playerId) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;
    if (!game.drawnCard) return false;
    if (game.pendingPenalty || game.pendingWild) return false;
    if (!isPlayersTurn(game, playerId)) return false;

    advanceTurn(game);

    return true;
}

function callUno(channelId, playerId) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;

    const player = game.players.find(p => p.id === playerId);

    if (!player || player.hand.length !== 1) return false;
    if (player.calledUno) return false;

    if (game.unoPending === playerId) {
        game.unoPending = null;
    }

    player.calledUno = true;

    return true;
}

function catchUno(channelId, playerId) {
    const game = getGame(channelId);

    if (!game || !game.started || game.winner) return false;
    if (!game.unoPending) return false;

    if (!isValidPlayer(game, playerId)) return false;

    const targetId = game.unoPending;

    if (targetId === playerId) return false;

    const player = game.players.find(p => p.id === targetId);

    if (!player || player.hand.length !== 1) return false;
    if (player.calledUno) return false;

    const cards = drawFromDeck(game, 2);

    player.hand.push(...cards);
    player.calledUno = false;
    game.unoPending = null;

    return {
        success: true,
        playerId: targetId,
        amount: cards.length
    };
}

function removeGame(channelId) {
    return games.delete(channelId);
}

module.exports = {
    games,
    createGame,
    joinGame,
    startGame,
    playCards,
    chooseColor,
    drawPenalty,
    drawCard,
    passTurn,
    callUno,
    catchUno,
    getGame,
    removeGame
};
