# Königsallee, department stores and Triton fountain

Part of the game: switch `boulevard`, [docs/dev/boulevard.md](../../../docs/dev/boulevard.md).

## Known

- **Place and height of the fronts:** measured from the city model (Geobasis NRW) that the world is baked from. 54 fronts on both sides of the moat, three on Heinrich-Heine-Platz.
- **Triton fountain:** by Friedrich Coubillier, 1898 to 1902 (duesseldorf.de). Photos of 31 July 2005 show it running, with a wide fan of water out of the fish's mouth. The figure kneels over the fish, one hand at its jaw, the trident behind the shoulder; a child lies on the fish's back; two corner fountains with shells and figures.
- **Department store at the north end:** by Joseph Maria Olbrich, 1909. Photos of 2005 show dark metal awnings and lit windows.
- **House on Heinrich-Heine-Platz:** by Otto Engler, opened on 10 March 1915, reopened in 1984 after it had been moved back. Sources differ on how far: 23 m (visitduesseldorf.de) or 27 m (Wikipedia on the Wilhelm-Marx-Haus). Sandstone, pillars with three narrow windows between them, a low top storey, floodlit pillars (photos of 2006 and 2007).

- **Left out on Theodor-Körner-Straße:** the mapped wall (way 915419852) belongs to a stair to the underground station that the game does not have. The porch at the entrance of the hotel on the south side is left out too: the hotel's house of today opened in 2008.

- **Moat, bridges, promenade, arcades:** switches `canalStreet` and `arcadeHouse`, [canal-street.md](../../../docs/dev/canal-street.md), [arcade-house.md](../../../docs/dev/arcade-house.md). Water's edge and bridges from the map, heights and house walls from the city model, paving and widths from the state's aerial photo. The southern pavement of the bridge at Benrather Straße is missing in the map's bridge and was added after the aerial photo.

## Invented

- Bays, storeys and details of the arcades and both bridges are estimated from photos, not measured; the arcades' wing on Blumenstraße is drawn alike over its whole length. "Prinzen Arkaden" is the invented name of the arcades.

- Every shop, its name, its goods and its awning, and the style of the storeys above. The real fronts of 2005 are not copied house by house.
- The names of both stores in the default build: "Kaufhaus am Königsgraben" and "Haus Engelhardt". The real names stand in `store.json` and show only in a build with `VITE_NAMES=real`.
- The Christmas windows with toy animals. That big stores had such windows is well known; no source was found for this house in 2005. Animals and scenes are our own, without any maker's mark.
- The fountain runs all year in the game. The baked model shows it in winter, with the water off.

## Pictures looked at

Only to look at; no photo is part of the game. All from Wikimedia Commons, by file name:

- Fountain: "Königsallee, Tritonenbrunnen, Ostseite, nach Renovierung, Düsseldorf April 2021.jpg" (Kürschner, CC0), "Düsseldorf Königsallee Tritonenbrunnen 001.JPG" (Janericloebe, public domain), "Tritonenbrunnen am Stadtgraben, Königsallee Düsseldorf.jpg" (Jula2812, CC BY-SA 4.0), "Nördlicher Abschluss des Königsgrabens.png" (1904, public domain)
- Avenue: "Koenigsalle-2.JPG", "Koenigsalle-3.JPG", "Ddorf-koenigsallee.JPG" (Danielsp, 31 July 2005, CC BY-SA 3.0), "Düsseldorf-Stadtmitte Eingang Kö-Galerie.jpg" (Marek Gehrmann, CC BY-SA 3.0), "Düsseldorf Stadtgraben by night.jpg" (Till Niermann, CC BY-SA 3.0)
- Toy windows: "Kuscheltiere-Kaufhof.JPG" (Mattes, public domain)
- House on the square: "Carsch-Haus Düsseldorf mit Pavillon.jpg" (Johann H. Addicks, CC BY-SA 3.0), "Carsch-Haus-Duesseldorf 2.jpg" (Luekk, CC BY-SA 2.5), "Düsseldorf - Carsch-Haus.jpg", "(2)", "(3)" (Fred Romero, CC BY 2.0), "Düsseldorf, Carsch-Haus, April 2017 (1).jpg", "(2)" (Kürschner, public domain)
- Moat and promenade: "GER Düsseldorf, Königsallee, Stadtgraben 0001.jpg", "0002", "0003", "0004", "0006", "0007", "0010", "0014" (-wuppertaler, 2024, CC BY 4.0; 0004 and 0006 show the footbridge at Bastionstraße), "Königsallee, Kö-Graben, Düsseldorf, 18. Januar 2024.JPG" (Kürschner, CC0), "Koenigsallee Duesseldorf v1.jpg", "v2.jpg" (public domain), "Stadtgraben, Düsseldorf, Juni 2014.JPG" (Bahnfrend, CC BY-SA 4.0)
- Bridge at Benrather Straße: "Benratherstraßenbrücke (at Kö) - panoramio.jpg", "Königsallee nach Benrather Straße - panoramio.jpg" (b.lastorina, 2009, CC BY-SA 3.0)
- Arcades: "GER Düsseldorf, Schadow-Arkaden 0001.jpg" (-wuppertaler, CC BY 4.0), "Schadow-Arkaden 2016.jpg" (Noebse, CC BY-SA 4.0), "Schadow Arkaden.jpg" (Mabit1, 2020, CC BY-SA 4.0), "Schadow aussen 2.jpg" (SchadowArkaden, CC BY-SA 4.0), "Schadow Arkaden Düsseldorf.jpg", "2", "3" (Johann H. Addicks, 2006, CC BY-SA 3.0), "Blumenstraße 2-6 (Düsseldorf), Juni 2025 (2).jpg", "Schadow-Arkaden, Düsseldorf, Karfreitag 2025.jpg" (Kürschner, CC0)
