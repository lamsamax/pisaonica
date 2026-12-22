# Pisaonica

Putopisni blog: priče s putovanja prikazane kao razglednice, s mjestom, naslovnom slikom, slikama u tekstu, nacrtima i objavom.

Stranica je napravljena kao Claude artifact i koristi njegovu bazu podataka (`db`) i spremište slika (`assets`). Zato pune funkcije (čuvanje i učitavanje priča, slike) rade samo kad je otvorena na claude.ai. Otvorena izvan claude.ai, stranica se učita, ali ne prikazuje priče.

## Datoteke

- `pisaonica.html`: cijela stranica (HTML, CSS i JavaScript u jednoj datoteci)

## Pisanje

- `## Podnaslov`, `**masno**`, `*kurziv*`, `> citat`, `- lista`, `---` razdjelnik
- `[link](https://…)`
- Slike se dodaju dugmetom **Dodaj sliku**, prevlačenjem ili lijepljenjem (Ctrl+V) u polje za tekst.
