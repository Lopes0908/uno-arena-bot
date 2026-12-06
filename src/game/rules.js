
const COLORS = ['red', 'blue', 'green', 'yellow'];

function canPlayCard(card, topCard, activeColor) {
    if (!card || !topCard) return false;

    if (card.color === 'wild') return true;
    if (card.color === activeColor) return true;
    if (String(card.value) === String(topCard.value)) return true;

    return false;
}

function canPlayTogether(cards, topCard, activeColor) {
    if (!Array.isArray(cards) || cards.length < 2) return false;

    const first = cards[0];

    if (!first) return false;

    const sameValue = cards.every(card =>
        card &&
        String(card.value) === String(first.value)
    );

    if (!sameValue) return false;

    const isNumber = /^\d+$/.test(String(first.value));
    const isAllowedAction = ['reverse', 'skip'].includes(first.value);

    // Permite números iguais, Inverter juntos ou Bloquear juntos.
    if (!isNumber && !isAllowedAction) return false;

    // Pelo menos uma carta precisa combinar com a carta da mesa.
    return cards.some(card =>
        canPlayCard(card, topCard, activeColor)
    );
}

function getCardEffect(value) {
    switch (value) {
        case 'skip': return 'skip';
        case 'reverse': return 'reverse';
        case 'draw2': return 'draw2';
        case 'draw4': return 'draw4';
        case 'wild': return 'wild';
        default: return null;
    }
}

function getNextPlayer(currentPlayer, direction, totalPlayers) {
    return (
        (currentPlayer + direction + totalPlayers) %
        totalPlayers
    );
}

function canStackPenalty(card, pendingPenalty) {
    if (!card || !pendingPenalty) return false;

    if (pendingPenalty.type === 'draw2') {
        return card.value === 'draw2';
    }

    if (pendingPenalty.type === 'draw4') {
        return card.value === 'draw4';
    }

    return false;
}

function getPenaltyAmount(type) {
    switch (type) {
        case 'draw2': return 2;
        case 'draw4': return 4;
        default: return 0;
    }
}

module.exports = {
    COLORS,
    canPlayCard,
    canPlayTogether,
    getCardEffect,
    getNextPlayer,
    canStackPenalty,
    getPenaltyAmount
};
