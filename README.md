# Gutventures

A one-thumb game about the gut. Steer a poo, eat the 🥦, dodge the 🍕.

Play it at [gut.marc.tt](https://gut.marc.tt).

## How it works

The phone never sends a score. It sends the moves, and the server replays them with the same game code to work the score out.

- `src/domain`: the game rules, shared by the web and the server
- `src/server`: Hono API and Postgres
- `src/web`: React screens and the canvas game

More in the docs:

- [PRD](PRD.md): what it does
- [Decisions](DECISIONS.md): why it's built this way
- [Plans](plans/): how each piece was built

## Run

Needs Node 24+, and Docker for the dev database.

```sh
npm ci
cp .env.example .env
npm run dev
```

`npm test` needs neither Docker nor a database.
