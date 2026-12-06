
const COLORS = ['red', 'blue', 'green', 'yellow'];

function createDeck() {
    const deck = [];
    let id = 0;

    function addCard(color, value) {
        deck.push({
            id: id++,
            color,
            value
        });
    }

    for (const color of COLORS) {
        addCard(color, '0');

        for (let number = 1; number <= 9; number++) {
            addCard(color, String(number));
            addCard(color, String(number));
        }

        for (const action of ['skip', 'reverse', 'draw2']) {
            addCard(color, action);
            addCard(color, action);
        }
    }

    for (let i = 0; i < 4; i++) {
        addCard('wild', 'wild');
        addCard('wild', 'draw4');
    }

    return deck;
}

function shuffleDeck(deck) {
    const shuffled = [...deck];

    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [shuffled[i], shuffled[j]] =
            [shuffled[j], shuffled[i]];
    }

    return shuffled;
}

function drawCards(deck, amount) {
    const cards = [];

    for (let i = 0; i < amount; i++) {
        if (deck.length === 0) {
            break;
        }

        cards.push(deck.pop());
    }

    return cards;
}

module.exports = {
    COLORS,
    createDeck,
    shuffleDeck,
    drawCards
};
