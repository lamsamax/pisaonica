# Pisaonica

Putopisni blog na Netlifyju. Priče se prikazuju kao razglednice, s mjestom, naslovnom slikom i slikama u tekstu.

- **Autor** (prijava lozinkom): piše priče, čuva nacrte, objavljuje, uređuje, briše i mijenja redoslijed priča.
- **Čitaoci**: čitaju objavljene priče i mogu ostaviti srce. Ništa drugo.

## Postavljanje (jednom)

1. U Netlifyju otvori **Project configuration → Environment variables** i dodaj varijablu `ADMIN_PASSWORD` sa svojom lozinkom.
2. Pokreni novi deploy: **Deploys → Trigger deploy → Deploy site**.
3. Na stranici klikni **Prijava** u dnu i upiši lozinku.

## Kako je napravljeno

- `public/index.html`: stranica (HTML, CSS i JavaScript u jednoj datoteci)
- `netlify/functions/api.mjs`: server koji priče, slike i srca čuva u **Netlify Blobs**
- `netlify.toml`: Netlify postavke

| Ruta | Ko | Šta radi |
|---|---|---|
| `GET /api/posts` | svi | objavljene priče (autor vidi i nacrte) |
| `PUT /api/posts/:id`, `DELETE /api/posts/:id` | autor | čuvanje i brisanje priče |
| `POST /api/order` | autor | redoslijed objavljenih priča |
| `POST /api/images`, `GET /img/:id` | autor / svi | dodavanje i prikaz slika |
| `POST /api/likes/:id` | svi | srce (+1 ili −1) |
| `GET/PUT /api/meta` | svi / autor | naziv i podnaslov bloga |

## Pisanje

`## Podnaslov`, `**masno**`, `*kurziv*`, `> citat`, `- lista`, `---` razdjelnik, `[link](https://…)`. Slike se dodaju dugmetom **Dodaj sliku**, prevlačenjem ili lijepljenjem (Ctrl+V).
