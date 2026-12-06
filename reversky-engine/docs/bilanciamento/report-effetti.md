# Report del valore degli effetti

Generato da `EffectAblationSimulationTest` con `gradlew effectTest` (`ENG-42`, fase 2): non si modifica a mano, si rigenera. Gli stessi seed danno lo stesso report.

## Come è fatto

- Configurazione: 30 PV, +1 ATK contro +1 DEF, 20.000 partite di base (16 accoppiamenti × 1.250), seed 20261120 + accoppiamento × 1.250 + partita; mazzi casuali come in `report-bilanciamento.md`.
- Partite appaiate: per ogni carta si rigiocano, con gli stessi seed e mazzi, le partite in cui i due mazzi ne hanno un numero diverso di copie, con la carta senza effetto. Il valore per copia è la pendenza del guadagno sulla differenza di copie, cambiata di segno.
- Senza effetto: una creatura perde il codice; Spell, Hidden, Terreni e Oggetti hanno un effetto che non fa niente, quindi il valore è quello di tutta la carta (un Terreno perde anche il bonus base).
- Giudizio: le creature contro il prezzo del loro effetto (`ps_effetto`), le altre carte contro la media in V del loro tipo; troppo forte o troppo debole se lo scarto supera 2,0 punti di V e il 50% del riferimento.
- Dati di ogni carta: `report-effetti-carte.csv`.

## Taratura

+1 DEF su 28 creature senza effetto: 1 punto di V vale 1,40 punti per copia (da una creatura all'altra varia di 1,50 punti).

## Creature

| Carta | Fazione | Rarità | Partite | Valore per copia | Valore in V | PS | Riferimento | Scarto | Giudizio |
|---|---|---|---|---|---|---|---|---|---|
| Null Witness | Archive | Mythic | 5.019 | 9,50 punti | 6,8 ± 0,4 | 5,2 | 5,2 | +1,6 | ok |
| Nure-onna | Dream | Rare | 4.892 | 2,47 punti | 1,8 ± 0,2 | 0,6 | 0,6 | +1,2 | ok |
| Rokurokubi | Dream | Uncommon | 5.918 | 3,09 punti | 2,2 ± 0,2 | 1,2 | 1,2 | +1,0 | ok |
| Gnawing Witness | Wound | Uncommon | 5.982 | 2,39 punti | 1,7 ± 0,2 | 1,3 | 1,3 | +0,4 | ok |
| Hidebehind | Invitation | Uncommon | 5.882 | 4,16 punti | 3,0 ± 0,2 | 2,6 | 2,6 | +0,4 | ok |
| Threadbound Doll | Dream | Uncommon | 6.018 | 2,91 punti | 2,1 ± 0,2 | 1,8 | 1,8 | +0,3 | ok |
| Sculpture | Archive | Uncommon | 5.965 | 2,61 punti | 1,9 ± 0,2 | 1,6 | 1,6 | +0,3 | ok |
| Face Collector | Dream | Rare | 4.910 | 7,12 punti | 5,1 ± 0,3 | 4,9 | 4,9 | +0,2 | ok |
| Faded Name Tag | Wound | Uncommon | 6.004 | 2,23 punti | 1,6 ± 0,2 | 1,5 | 1,5 | +0,1 | ok |
| Hollow Wyrm | Wound | Legendary | 5.529 | 8,90 punti | 6,4 ± 0,4 | 6,3 | 6,3 | +0,1 | ok |
| Kappa | Dream | Uncommon | 5.994 | 2,94 punti | 2,1 ± 0,2 | 2,1 | 2,1 | -0,0 | ok |
| Hounds | Wound | Mythic | 4.882 | 2,78 punti | 2,0 ± 0,2 | 2,0 | 2,0 | -0,0 | ok |
| The Exit Attendant | Wound | Uncommon | 5.928 | 1,98 punti | 1,4 ± 0,2 | 1,5 | 1,5 | -0,1 | ok |
| Skin-Stealers | Wound | Rare | 4.934 | 4,47 punti | 3,2 ± 0,3 | 3,3 | 3,3 | -0,1 | ok |
| Woodland Door | Archive | Mythic | 4.833 | 6,29 punti | 4,5 ± 0,3 | 4,6 | 4,6 | -0,1 | ok |
| Baku | Dream | Mythic | 4.859 | 5,87 punti | 4,2 ± 0,3 | 4,3 | 4,3 | -0,1 | ok |
| Howlers | Wound | Uncommon | 5.950 | 2,85 punti | 2,0 ± 0,2 | 2,2 | 2,2 | -0,2 | ok |
| Yuki-onna | Dream | Rare | 4.854 | 6,07 punti | 4,3 ± 0,3 | 4,5 | 4,5 | -0,2 | ok |
| Old Man | Archive | Rare | 4.927 | 4,07 punti | 2,9 ± 0,3 | 3,1 | 3,1 | -0,2 | ok |
| Drowned Memory | Archive | Rare | 4.920 | 7,18 punti | 5,1 ± 0,3 | 5,4 | 5,4 | -0,3 | ok |
| Thorned Matriarch | Invitation | Mythic | 4.893 | 8,46 punti | 6,0 ± 0,4 | 6,5 | 6,5 | -0,5 | ok |
| Too Spooky | Archive | Uncommon | 5.881 | 1,86 punti | 1,3 ± 0,1 | 1,8 | 1,8 | -0,5 | ok |
| Reptile | Archive | Rare | 4.763 | 4,24 punti | 3,0 ± 0,2 | 3,5 | 3,5 | -0,5 | ok |
| Noppera-bō | Dream | Uncommon | 6.028 | 2,96 punti | 2,1 ± 0,2 | 2,6 | 2,6 | -0,5 | ok |
| Undying Blossom | Dream | Mythic | 4.873 | 10,48 punti | 7,5 ± 0,4 | 8,0 | 8,0 | -0,5 | ok |
| Footprint Collector | Invitation | Uncommon | 5.994 | 1,92 punti | 1,4 ± 0,2 | 1,9 | 1,9 | -0,5 | ok |
| Plague Doctor | Archive | Uncommon | 5.965 | 2,83 punti | 2,0 ± 0,2 | 2,6 | 2,6 | -0,6 | ok |
| Spearfinger | Invitation | Rare | 4.929 | 3,52 punti | 2,5 ± 0,2 | 3,1 | 3,1 | -0,6 | ok |
| Nurikabe | Dream | Uncommon | 5.970 | 3,36 punti | 2,4 ± 0,2 | 3,0 | 3,0 | -0,6 | ok |
| Queen of Lost Paths | Invitation | Legendary | 5.540 | -0,90 punti | -0,6 ± 0,4 | 0,0 | 0,0 | -0,6 | ok |
| Building Director | Wound | Rare | 4.831 | 3,56 punti | 2,5 ± 0,3 | 3,2 | 3,2 | -0,7 | ok |
| Name Collector | Archive | Uncommon | 5.908 | 2,67 punti | 1,9 ± 0,2 | 2,6 | 2,6 | -0,7 | ok |
| Wampus Cat | Invitation | Uncommon | 5.983 | 2,24 punti | 1,6 ± 0,2 | 2,3 | 2,3 | -0,7 | ok |
| Silent Shepherd | Invitation | Uncommon | 5.976 | 2,46 punti | 1,8 ± 0,2 | 2,5 | 2,5 | -0,7 | ok |
| Room Zero Operator | Wound | Rare | 4.859 | 6,38 punti | 4,5 ± 0,3 | 5,3 | 5,3 | -0,8 | ok |
| Torii Shadow | Dream | Uncommon | 5.974 | 1,60 punti | 1,1 ± 0,2 | 2,0 | 2,0 | -0,9 | ok |
| Bloodless Hound | Invitation | Rare | 4.932 | 3,46 punti | 2,5 ± 0,2 | 3,4 | 3,4 | -0,9 | ok |
| Stitched Corridor | Wound/Archive | Mutant | 8.942 | 9,03 punti | 6,4 ± 0,3 | 7,4 | 7,4 | -1,0 | ok |
| Jorōgumo | Dream | Rare | 4.802 | 6,07 punti | 4,3 ± 0,3 | 5,3 | 5,3 | -1,0 | ok |
| White Stag | Invitation | Uncommon | 6.000 | 2,00 punti | 1,4 ± 0,2 | 2,4 | 2,4 | -1,0 | ok |
| The Caretaker | Wound | Mythic | 4.943 | 4,64 punti | 3,3 ± 0,3 | 4,3 | 4,3 | -1,0 | ok |
| Young Girl | Archive | Uncommon | 5.915 | 2,67 punti | 1,9 ± 0,2 | 3,0 | 3,0 | -1,1 | ok |
| Daybreak | Archive | Legendary | 5.655 | 14,33 punti | 10,2 ± 0,4 | 11,4 | 11,4 | -1,2 | ok |
| Doppelganger | Wound | Rare | 4.898 | 5,31 punti | 3,8 ± 0,3 | 5,0 | 5,0 | -1,2 | ok |
| Deathmoths | Wound | Mythic | 4.876 | 5,23 punti | 3,7 ± 0,3 | 5,0 | 5,0 | -1,3 | ok |
| Shy Guy | Archive | Uncommon | 5.922 | 1,73 punti | 1,2 ± 0,1 | 2,5 | 2,5 | -1,3 | ok |
| The Preacher | Invitation | Rare | 4.886 | 3,07 punti | 2,2 ± 0,2 | 3,5 | 3,5 | -1,3 | ok |
| Anantashesha | Archive | Mythic | 4.870 | 7,11 punti | 5,1 ± 0,3 | 6,5 | 6,5 | -1,4 | ok |
| Living Waiting Room | Wound | Uncommon | 5.912 | 3,02 punti | 2,2 ± 0,2 | 3,6 | 3,6 | -1,4 | ok |
| The Unspoken | Archive | Rare | 4.854 | 4,28 punti | 3,1 ± 0,2 | 4,5 | 4,5 | -1,4 | ok |
| Unseen Matriarch | Dream | Mythic | 4.922 | 4,18 punti | 3,0 ± 0,3 | 4,5 | 4,5 | -1,5 | ok |
| Kitsune | Dream | Legendary | 5.571 | 7,92 punti | 5,6 ± 0,3 | 7,2 | 7,2 | -1,6 | ok |
| Nameless Caller | Invitation | Uncommon | 5.959 | 2,65 punti | 1,9 ± 0,2 | 3,6 | 3,6 | -1,7 | ok |
| Wretches | Wound | Uncommon | 5.942 | 2,60 punti | 1,9 ± 0,2 | 3,6 | 3,6 | -1,7 | ok |
| Bell Witch | Invitation | Rare | 4.857 | 3,70 punti | 2,6 ± 0,3 | 4,5 | 4,5 | -1,9 | ok |
| Bigfoot | Invitation | Mythic | 4.888 | 6,14 punti | 4,4 ± 0,3 | 6,6 | 6,6 | -2,2 | ok |
| Wendigo | Invitation | Legendary | 5.579 | 7,01 punti | 5,0 ± 0,3 | 7,4 | 7,4 | -2,4 | ok |
| Mothman | Invitation | Mythic | 4.946 | 4,54 punti | 3,2 ± 0,3 | 5,8 | 5,8 | -2,6 | ok |
| Rootwraith | Invitation/Dream | Mutant | 8.962 | 6,82 punti | 4,9 ± 0,3 | 7,9 | 7,9 | -3,0 | ok |
| Epicenter | Archive | Legendary | 5.474 | 7,30 punti | 5,2 ± 0,3 | 8,6 | 8,6 | -3,4 | ok |
| Shuten-dōji | Dream | Legendary | 5.637 | 8,34 punti | 6,0 ± 0,3 | 10,1 | 10,1 | -4,1 | ok |
| Smiler | Wound | Legendary | 5.633 | 6,55 punti | 4,7 ± 0,3 | 10,1 | 10,1 | -5,4 | troppo debole |

## Spell

| Carta | Fazione | Rarità | Partite | Valore per copia | Valore in V | PS | Riferimento | Scarto | Giudizio |
|---|---|---|---|---|---|---|---|---|---|
| Anchored Veil |  | Uncommon | 10.852 | 7,57 punti | 5,4 ± 0,2 | 5,1 | 4,5 | +0,9 | ok |
| Endless Water |  | Uncommon | 10.847 | 7,24 punti | 5,2 ± 0,2 | 4,8 | 4,5 | +0,7 | ok |
| Skin Fracture |  | Uncommon | 10.932 | 6,88 punti | 4,9 ± 0,2 | 4,9 | 4,5 | +0,4 | ok |
| Registry Pact |  | Uncommon | 10.850 | 6,72 punti | 4,8 ± 0,2 | 4,7 | 4,5 | +0,3 | ok |
| Rift Call |  | Uncommon | 10.921 | 6,71 punti | 4,8 ± 0,2 | 4,9 | 4,5 | +0,3 | ok |
| Reverse Bite |  | Uncommon | 10.840 | 6,39 punti | 4,6 ± 0,2 | 4,9 | 4,5 | +0,1 | ok |
| Reverse Fusion |  | Uncommon | 10.833 | 6,07 punti | 4,3 ± 0,2 | 4,5 | 4,5 | -0,1 | ok |
| Dissolution |  | Uncommon | 10.793 | 6,05 punti | 4,3 ± 0,2 | 4,7 | 4,5 | -0,2 | ok |
| Echo of the Forgotten |  | Uncommon | 10.838 | 5,99 punti | 4,3 ± 0,2 | 4,5 | 4,5 | -0,2 | ok |
| Emergency Pill |  | Uncommon | 10.821 | 5,42 punti | 3,9 ± 0,2 | 3,5 | 4,5 | -0,6 | ok |
| Bottomless Feast |  | Uncommon | 10.818 | 5,21 punti | 3,7 ± 0,2 | 4,4 | 4,5 | -0,8 | ok |
| Rain Armor |  | Uncommon | 10.721 | 5,09 punti | 3,6 ± 0,2 | 4,2 | 4,5 | -0,9 | ok |

## Hidden

| Carta | Fazione | Rarità | Partite | Valore per copia | Valore in V | PS | Riferimento | Scarto | Giudizio |
|---|---|---|---|---|---|---|---|---|---|
| Unseen Exit |  | Uncommon | 8.594 | 6,08 punti | 4,3 ± 0,3 | 3,9 | 3,4 | +1,0 | ok |
| Last Sanctuary |  | Uncommon | 8.387 | 5,92 punti | 4,2 ± 0,3 | 3,7 | 3,4 | +0,8 | ok |
| Hostile Presence |  | Uncommon | 6.042 | 5,45 punti | 3,9 ± 0,3 | 3,2 | 3,4 | +0,5 | ok |
| Static Interference |  | Uncommon | 6.139 | 4,68 punti | 3,3 ± 0,3 | 3,5 | 3,4 | -0,0 | ok |
| Breaking Point |  | Uncommon | 6.132 | 4,65 punti | 3,3 ± 0,3 | 3,8 | 3,4 | -0,1 | ok |
| Survival Instinct |  | Uncommon | 8.527 | 4,37 punti | 3,1 ± 0,2 | 3,2 | 3,4 | -0,3 | ok |
| Echo Strike |  | Uncommon | 6.087 | 4,22 punti | 3,0 ± 0,3 | 3,1 | 3,4 | -0,4 | ok |
| Remnants of Reality |  | Uncommon | 8.554 | 2,59 punti | 1,8 ± 0,2 | 2,5 | 3,4 | -1,5 | ok |

## Terreni

| Carta | Fazione | Rarità | Partite | Valore per copia | Valore in V | PS | Riferimento | Scarto | Giudizio |
|---|---|---|---|---|---|---|---|---|---|
| Devouring Abyss | Dream | Rare | 7.500 | 24,41 punti | 17,4 ± 0,4 | 5,3 | 14,4 | +3,0 | ok |
| Hollow Clearing | Invitation | Rare | 7.500 | 20,67 punti | 14,8 ± 0,4 | 3,8 | 14,4 | +0,3 | ok |
| Watching Rift | Archive | Rare | 7.500 | 18,33 punti | 13,1 ± 0,4 | 4,9 | 14,4 | -1,4 | ok |
| Echo Rift | Wound | Rare | 7.500 | 17,49 punti | 12,5 ± 0,4 | 4,2 | 14,4 | -2,0 | ok |

## Oggetti

| Carta | Fazione | Rarità | Partite | Valore per copia | Valore in V | PS | Riferimento | Scarto | Giudizio |
|---|---|---|---|---|---|---|---|---|---|
| Denied Exit Badge | Wound | Rare | 7.500 | 6,82 punti | 4,9 ± 0,3 | 5,3 | 3,4 | +1,5 | ok |
| Torii Bell | Dream | Rare | 7.500 | 4,40 punti | 3,1 ± 0,2 | 2,7 | 3,4 | -0,2 | ok |
| Sealed File Zero | Archive | Rare | 7.500 | 4,03 punti | 2,9 ± 0,2 | 2,9 | 3,4 | -0,5 | ok |
| False Paths Compass | Invitation | Rare | 7.500 | 3,55 punti | 2,5 ± 0,2 | 3,3 | 3,4 | -0,8 | ok |

## Avvisi

- Smiler (Creature, Legendary): troppo debole, 4,7 V contro 10,1 (-5,4).
