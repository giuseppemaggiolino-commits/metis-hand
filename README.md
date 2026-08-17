# Mano della Verità V0.2 — memoria somatosensoriale

V0.2 aggiunge il primo **BodyState persistente**.

## Novità
- ogni contatto diventa un episodio temporale;
- viene mantenuta una traccia spaziale non linguistica sulla mano;
- la traccia persiste in `localStorage` anche chiudendo il browser;
- nessuna zona viene chiamata "palmo", "carezza", "indice", ecc.;
- `PACCHETTO RICORDO CIECO` esporta lo stato appreso senza includere il log episodico grezzo;
- `ESPORTA MEMORIA` produce invece il backup completo, utile per debug;
- chiudere una sessione NON cancella la memoria storica.

## Importante
Questa è ancora la parte sensoriale locale. Il prossimo modulo sarà **Metis Bridge**:
BodyState persistente -> adattatore percettivo -> Metis -> intenzione motoria -> mano.

Per evitare di "dare la risposta" a Metis, il bridge userà normalmente il pacchetto cieco/stato
e terrà il log tecnico completo separato per il confronto successivo.

## Avvio
Da terminale nella cartella:

    python -m http.server 8000

Poi:

    http://localhost:8000

Su telefono/tablet, servire la cartella da PC oppure pubblicarla su hosting statico HTTPS.
