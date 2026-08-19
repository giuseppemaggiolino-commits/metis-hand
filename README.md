# Metis Body / Manina V2 — calibrazione tattile

V2 estende il **BodyState persistente** senza modificare tunnel, dominio, bridge o MCP stabile.

## Novità
- ogni contatto diventa un episodio temporale;
- viene mantenuta una traccia spaziale non linguistica sulla mano;
- la traccia persiste in `localStorage` anche chiudendo il browser;
- nessuna zona viene chiamata "palmo", "carezza", "indice", ecc.;
- `PACCHETTO RICORDO CIECO` esporta lo stato appreso senza includere il log episodico grezzo;
- `ESPORTA MEMORIA` produce invece il backup completo, utile per debug;
- chiudere una sessione NON cancella la memoria storica.
- `recentEpisodes` espone gli ultimi 10 episodi nel BodyState;
- ogni nuovo episodio conserva campioni grezzi normalizzati e metriche primitive di continuità,
  discontinuità, granularità, regolarità e periodicità;
- le metriche temporali sono normalizzate rispetto a velocità e frequenza di campionamento;
- la sessione di calibrazione cieca ha reveal, note libere, export e reset indipendente;
- i riferimenti 0.10, 0.40, 0.59 e 1.00 sono osservazioni iniziali, non soglie;
- non vengono assegnate categorie semantiche di texture o soglie SUB/TAT/SAT/CNF.

## Compatibilità stabile

Il bridge resta su `http://localhost:8787`. Cloudflare, il tunnel `metis-body`,
`mcp.metisbody.com` e il plugin ChatGPT **Metis Body Stable** non vengono configurati
o ricreati da questo repository. `get_body_state` continua a essere una lettura dello
stato pubblicato: la UI scrive soltanto tramite l'endpoint bridge esistente.

Per evitare di "dare la risposta" a Metis, il bridge userà normalmente il pacchetto cieco/stato
e terrà il log tecnico completo separato per il confronto successivo.

## Avvio
Da terminale nella cartella:

    python3 -m http.server 8000

Poi:

    http://localhost:8000

Su telefono/tablet, servire la cartella da PC oppure pubblicarla su hosting statico HTTPS.

## Test

    npm test
