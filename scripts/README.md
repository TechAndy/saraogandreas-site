# Kryptering av Saras side

Saras side på `/sara/` leser bare den krypterte filen `sara/data.enc.json`. Repoet er offentlig, så **klartekst med ekte bryllupsdata skal aldri committes**.

`sara/data.enc.json` er den krypterte fila siden leser. Passordet skal ikke ligge i repoet.

Masterfila er Google-arket «Bryllupsplan». Arket skal ikke skrives til. En ukentlig jobb kan lage JSON etter skjemaet under, kryptere den, og committe bare `sara/data.enc.json`.

## Krav

- Node.js 20 eller nyere
- Ingen eksterne npm-pakker (bruker innebygd `crypto`)

## Kryptere

```bash
export SARA_PAGE_PASSWORD='velg-et-sterkt-passord'
node scripts/encrypt-data.mjs sti/til/bryllupsplan.plain.json
```

Skriptet skriver `sara/data.enc.json` i formatet siden dekrypterer:

```json
{
  "v": 1,
  "salt": "<base64, 16 byte>",
  "iv": "<base64, 12 byte>",
  "iterations": 600000,
  "ciphertext": "<base64, AES-256-GCM med auth-tag>"
}
```

Algoritme:

- AES-256-GCM
- Nøkkel fra PBKDF2-SHA256
- 600 000 iterasjoner
- Tilfeldig 16-byte salt og 12-byte IV for hver kryptering
- `ciphertext` er chiffertekst etterfulgt av 16-byte GCM-tag, deretter base64

## Dekryptere (kontroll)

```bash
export SARA_PAGE_PASSWORD='velg-et-sterkt-passord'
node scripts/decrypt-data.mjs
node scripts/decrypt-data.mjs sara/data.enc.json /tmp/sjekk.plain.json
```

Uten utfil skrives klartekst til stdout. Ikke lagre den i repoet.

Når dataene endres: krypter på nytt, erstatt `sara/data.enc.json`, og commit bare den krypterte fila.

## Klartekst-skjema

Alle seksjoner og enkeltfelt er valgfrie. Mangler et felt, en liste eller en hel seksjon, skjuler siden det. Tomme kort vises ikke.

```json
{
  "meta": {
    "generatedAt": "2026-12-29T08:00:00+01:00",
    "source": "Bryllupsplan"
  },
  "overview": {
    "figures": [{ "label": "Dager igjen", "value": "158" }],
    "roles": [{ "role": "Toastmaster", "name": "Navn", "status": "avklart", "note": "" }]
  },
  "tasks": [
    {
      "nr": 1,
      "task": "Eksempeloppgave",
      "period": "Vinter 2026",
      "owner": "Sara",
      "status": "åpen",
      "deadline": "2027-01-15",
      "note": ""
    }
  ],
  "vendors": [
    {
      "category": "Foto",
      "name": "Eksempel Foto",
      "status": "forespurt",
      "price": "0",
      "note": ""
    }
  ],
  "offers": [
    {
      "category": "Foto",
      "vendor": "Eksempel Foto",
      "date": "2026-11-01",
      "description": "Eksempeltilbud",
      "perPerson": "",
      "total": "1000",
      "note": ""
    }
  ],
  "guests": {
    "summary": { "yes": 1, "no": 0, "noAnswer": 1, "total": 2, "saveTheDate": "15/15 svart" },
    "list": [
      {
        "name": "Navn",
        "side": "Sara",
        "rsvp": "ja",
        "allergies": "",
        "bus": "ja",
        "note": ""
      }
    ]
  },
  "seating": [{ "table": "Bord 1", "guests": ["Navn"] }],
  "budget": {
    "totals": [{ "label": "Estimert", "value": "10000" }],
    "items": [
      {
        "post": "Eksempelpost",
        "estimate": "10000",
        "actual": "0",
        "paid": "0",
        "remaining": "10000",
        "note": ""
      }
    ]
  },
  "schedule": [
    {
      "day": "Lørdag 5. juni 2027",
      "time": "12.00",
      "what": "Vielse",
      "where": "Hvitsten kirke",
      "who": "Alle",
      "note": "",
      "status": "bekreftet"
    }
  ],
  "tips": ["Dette er et eksempel-tips."]
}
```

`owner` på oppgaver bør være `Sara`, `Andreas` eller `Begge`, slik at filtrene treffer. `status` på timeplanen vises som bekreftet eller utkast.

`guests.summary.saveTheDate` er valgfri tekst, for eksempel `15/15 svart`. Når feltet finnes, vises det som «Save the date». Mangler feltet, skjules det.

`.gitignore` utelater `*.plain.json`, `data/` og lignende klartekstfiler.
