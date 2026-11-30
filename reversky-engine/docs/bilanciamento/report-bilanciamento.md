# Report di bilanciamento

Generato da `BalanceSimulationTest` con `gradlew balanceTest` (`ENG-28`): non si modifica a mano, si rigenera. Gli stessi seed danno lo stesso report.

## Come è fatto

- Catalogo: `catalogo-finale.csv`, 120 carte, con il registro di tutti gli effetti dell'engine.
- Mazzi: di una sola fazione, nuovi a ogni partita. 20 creature della fazione (le Mutant valgono per entrambe le loro fazioni), il Terreno e l'Oggetto della fazione, 6 Spell, 2 Hidden. Ogni carta si sceglie a caso tra quelle ancora ammesse dai limiti dell'API: copie Common 3, Uncommon 2 (anche Spell e Hidden), Rare 2, Mythic, Legendary e Mutant 1; massimo 2 Legendary, 2 Mythic, 1 Mutant, 5 Rare contando Terreno e Oggetto; al massimo una Hidden `DAMAGE`.
- Partite: 16 accoppiamenti ordinati di fazioni (speculari compresi) × 2.500 = 40.000 per configurazione. La partita i dell'accoppiamento p ha seed 20261120 + p × 2.500 + i, uguale in tutte le configurazioni: cambiano solo le regole.
- Punteggio: vittoria 1, pareggio ½, sconfitta 0. Le fazioni e gli scontri diretti non contano le partite speculari; il primo giocatore (lo sfidante, che pesca per primo), la durata e le carte le contano tutte.
- Carte: "nel mazzo" se è nel mazzo di quel lato, "giocata" se è entrata in gioco (creatura in campo, Spell risolta, Hidden attivata, Terreno o Oggetto messo). Il gruppo è la rarità per le creature e il tipo per le altre carte; la sua media è pesata sulle partite.
- Il punteggio da giocata è sotto il 50% in quasi tutti i gruppi: chi perde gioca più carte, perché perde più creature. Il confronto dentro un gruppo resta valido (la banda di 10 punti usa il punteggio da giocata), il livello assoluto no: la scala delle rarità usa il punteggio nel mazzo, che non ha questo spostamento (deciso il 20 novembre).
- Avvisi: scontro di vantaggio fuori da 55-65%, scontro neutro e fazione fuori da 45-55%, ROUND_LIMIT sopra il 5%, primo giocatore fuori da 45-55%, carta a più di 10 punti dalla media del gruppo (con almeno 500 partite giocata), scala delle rarità delle creature non crescente.
- Dati di ogni carta: `report-carte.csv`.

## Sintesi

| Configurazione | Partite | Fazione migliore | Fazione peggiore | ROUND_LIMIT | Durata media | Primo giocatore | Avvisi |
|---|---|---|---|---|---|---|---|
| 30 PV, bonus D-04 approvato (+1 ATK contro +1 DEF) | 40.000 | Invitation 51,2% | Dream 48,7% | 0,0% | 36,7 | 49,2% | 0 |

## 30 PV, bonus D-04 approvato (+1 ATK contro +1 DEF)

### Fazioni

Contro le altre fazioni, senza le partite speculari.

| Fazione | Partite | Vittorie | Pareggi | Sconfitte | Punteggio |
|---|---|---|---|---|---|
| Wound | 15.000 | 7.484 | 73 | 7.443 | 50,1% |
| Invitation | 15.000 | 7.647 | 78 | 7.275 | 51,2% |
| Archive | 15.000 | 7.448 | 85 | 7.467 | 49,9% |
| Dream | 15.000 | 7.262 | 82 | 7.656 | 48,7% |

### Scontri diretti

Punteggio della fazione della riga contro quella della colonna, nei due posti. Ogni fazione batte quella indicata tra parentesi: atteso 55-65% contro di lei, 45-55% negli scontri neutri.

| | Wound | Invitation | Archive | Dream |
|---|---|---|---|---|
| Wound (Dream) | — | 50,9% | 41,6% | 57,9% |
| Invitation (Archive) | 49,1% | — | 61,8% | 42,9% |
| Archive (Wound) | 58,4% | 38,2% | — | 53,2% |
| Dream (Invitation) | 42,1% | 57,1% | 46,9% | — |

### Partite

- Primo giocatore (sfidante): 49,2%.
- Finite per punti vita (`LIFE_POINTS_ZERO` e `BOTH_LIFE_POINTS_ZERO`): 34,6%. D-01 cercava circa metà.
- Durata in round: media 36,7, minimo 11, mediana 37, 90° percentile 43, massimo 75.

| Motivo di fine | Partite | Quota |
|---|---|---|
| `BOTH_LIFE_POINTS_ZERO` | 0 | 0,0% |
| `LIFE_POINTS_ZERO` | 13.852 | 34,6% |
| `BOTH_DECKS_EMPTY` | 3.455 | 8,6% |
| `NO_CREATURES_LEFT` | 22.690 | 56,7% |
| `ROUND_LIMIT` | 3 | 0,0% |

### Rarità e tipi

Punteggio del lato che ha una carta del gruppo nel mazzo e del lato che l'ha giocata.

| Gruppo | Carte | Partite giocata | Nel mazzo | Da giocata |
|---|---|---|---|---|
| Common | 28 | 359.301 | 49,8% | 49,5% |
| Uncommon | 26 | 331.222 | 50,1% | 49,8% |
| Rare | 16 | 162.476 | 50,1% | 49,7% |
| Mythic | 12 | 124.643 | 50,2% | 49,7% |
| Legendary | 8 | 97.230 | 50,8% | 50,4% |
| Mutant | 2 | 48.376 | 50,5% | 50,0% |
| Spell | 12 | 368.077 | 50,0% | 49,9% |
| Hidden | 8 | 129.078 | 50,0% | 50,3% |
| Terreno | 4 | 73.326 | 50,0% | 51,2% |
| Oggetto | 4 | 72.926 | 50,0% | 49,5% |

### Avvisi

Nessuno.

### Carte fuori banda

Più di 10 punti dalla media del gruppo, con almeno 500 partite giocata.

Nessuna.

### Campione basso

Meno di 500 partite giocata: non si valutano.

Nessuna.

