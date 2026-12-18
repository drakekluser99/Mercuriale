# Fonti di Mercuriale: su quale base si pubblicano

Regola permanente: **su Mercuriale non entra nessun dato nuovo se manca l'approvazione esplicita di Yuri
o se la fonte non è libera.** «Libera» significa licenza aperta, open data con attribuzione, oppure
consenso scritto che consenta il riuso pubblico. Poter leggere una fonte non significa poterla
ripubblicare: prima di aggiungere una fonte si legge licenza e disclaimer, si scrive in questa pagina
(e nella PR) su quale base si pubblica, e si aspetta l'ok di Yuri.

## Verificate

### Eurostat — pagina `/energia` (luce e gas per le famiglie) · dal 17/12/2026

- **Cosa si pubblica**: prezzi semestrali dell'elettricità (`nrg_pc_204`) e del gas (`nrg_pc_202`) per i
  consumatori domestici, fascia «consumo medio», in €/kWh, con e senza imposte; la «media UE27» è un
  aggregato di Eurostat, non un calcolo nostro.
- **Base**: *Copyright notice and free re-use of data* di Eurostat
  (https://ec.europa.eu/eurostat/web/main/help/copyright-notice, letta il 18/12/2026). Il riuso dei dati
  statistici «for commercial or non-commercial purposes is authorised provided the source is
  acknowledged»; i contenuti editoriali sono CC BY 4.0. La stessa pagina chiede di dichiarare eventuali
  modifiche e di includere una nota di non responsabilità di Eurostat.
- **Come si adempie**: la nota di fonte in pagina cita Eurostat, i due dataset e la fascia; dice che la
  media UE27 è di Eurostat e non nostra; dichiara che il riuso è autorizzato con citazione della fonte e
  che Eurostat non è responsabile dell'uso che ne facciamo.
- **Nota**: Eurostat esclude dal permesso i materiali di terzi, i loghi e i marchi. Non usiamo né loghi
  né immagini di Eurostat.

## Altre fonti verificate il 18/12/2026

Verifica di @researcher, con le citazioni; il dettaglio riga per riga sta nella discussione del 18/12.

| Fonte | Dove | Base | Obblighi |
|---|---|---|---|
| Commissione Europea — Bollettino Petrolifero Settimanale | `/europa` | politica di riuso della Commissione (Decisione 2011/833/EU) → CC BY 4.0; il bollettino stesso: «Reproduction is authorised provided the source is acknowledged» | citare la fonte, dichiarare le modifiche (i nostri aggregati), niente endorsement |
| MIMIT — carburanti Italia | carburanti, province | dati aperti riutilizzabili «liberamente secondo i termini della licenza **IODL 2.0**» (`mimit.gov.it/it/open-data`) | attribuzione |
| ISTAT — indice NIC | inflazione | **CC BY 4.0** (note legali e pagina Open Data) | attribuzione, link alla licenza, indicare se modificato |
| EIA — carburanti USA | carburanti USA | pubblicazioni del governo statunitense: **pubblico dominio** | acknowledgment con la data («Source: U.S. EIA …»); il logo EIA non si usa |
| BFS — carburanti Svizzera | confronto CH | **OPEN-BY**: uso anche commerciale | citare autore, titolo e link |
| BCE — cambio CHF/EUR | conversione dei prezzi svizzeri | «free access and free reuse» | citare («Source: ECB statistics»); non modificare le statistiche, e dichiarare le trasformazioni |
| IMF PortWatch — traffico marittimo | `/traffico-marittimo` | *Special Terms for Statistical Data*: riuso, ridistribuzione e opere derivate ammessi con attribuzione, ma per ogni **riuso commerciale** va scritto a copyright@imf.org, e i download massivi automatizzati richiedono permesso | citare («Source: IMF PortWatch»), indicare le trasformazioni. **Oggi regge** perché il sito è gratuito e senza pubblicità; se un giorno entra una sponsorizzazione o diventa parte di un'attività commerciale, serve il permesso dell'IMF |

## Alpha Vantage — materie prime: base non sufficiente (18/12/2026)

Verificato sui *Terms of Service* di Alpha Vantage (PDF scaricato oggi da `alphavantage.co/terms_of_service`), non su riassunti:

- §2a: la licenza è «for **personal, non-commercial use**, unless you and Alpha Vantage have agreed otherwise in writing».
- §2a (iii-iv): l'uso è «commercial use» anche quando si fornisce informazione presa dalla piattaforma «as part of any type of commercial activity that **allows individuals or entities other than User to access information** directly or indirectly». Un sito pubblico rientra in questa descrizione.
- §20: le *Commodities APIs* usano la FRED® API e chi le usa «agree to be bound by the FRED® API Terms of Use», che vietano la conservazione e la ridistribuzione a terzi senza consenso scritto.

Quindi le 10 serie di materie prime pubblicate (Brent, WTI, gas, rame, mais, grano, alluminio, cotone, zucchero, caffè) **oggi non hanno una base che le sorregga**. Le strade, da decidere con Yuri:

1. **cambiare fonte**: le energetiche sono già nell'EIA (pubblico dominio: WTI, Brent, gas), metalli e agricoli nel **World Bank Commodity Price Data (Pink Sheet)**, CC BY 4.0 — da confermare serie per serie;
2. chiedere ad Alpha Vantage un accordo scritto (la §2a lo prevede: «unless … agreed otherwise in writing»);
3. togliere la sezione materie prime come si è fatto per il GME.

Finché una delle tre non è fatta, la regola in testa a questa pagina dice che quei dati non vanno pubblicati.

## Rimosse

### GME — PUN (elettricità) e IGI (gas) · rimossa il 18/12/2026

Pubblicata dal 17/12/2026 e rimossa il giorno dopo: il GME ha chiesto per email di togliere i propri dati
dal sito, che erano pubblicati senza autorizzazione scritta mentre la richiesta di consenso era ancora
aperta. Dettagli e cronologia: `/opt/data/mercuriale-gme/` (copia del thread e delle pagine com'erano).

**Lezione**: la richiesta di consenso non è un consenso. Una fonte che richiede autorizzazione scritta
non si pubblica «intanto che aspetto la risposta».
