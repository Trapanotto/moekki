# Mökki · Menschen

Gesichter, Haare, Kleidung und Skelette der Menschen in Koskela stammen aus der [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) und stehen unter der unten abgedruckten MIT-Lizenz. Mützen, Schals, Brillen, Tassen, der Bart des Joulupukki, die Winterkleidung und die übrigen Bewegungen gehören zu Mökki.

Verwendete Figuren: Business_Female_01, Business_Female_02, Business_Female_03, Business_Female_04, Business_Male_07, Delivery_Male_01, Female_Adult_01, Female_Adult_02, Female_Adult_05, Female_Adult_07, Female_Adult_09, Female_Adult_14, Female_Adult_15, Female_Child_01, Gardener_Male_01, Male_Adult_02, Male_Adult_03, Male_Adult_05, Male_Adult_06, Male_Adult_07, Male_Adult_08, Male_Adult_13, Male_Adult_14, Male_Child_01, Male_Child_02, Medical_Male_01.

Die Dateien in `public/people` sind bearbeitete Fassungen. In Blender hängen die Arme zuerst gerade herab, aus 81 Knochen werden 18, und die Gesichter lächeln mit geschlossenem Mund. Dazu kommen Blinzeln, Sprechen und eine Hand, die etwas greift. Die Bilder sind verkleinert. Ihr Alphakanal sagt, welche Stellen von Kleidung und Haaren eine andere Farbe bekommen dürfen. Jede Datei wird erst geladen, wenn jemand in die Nähe dieser Person kommt. [Die Besetzung](../game/world/cast.ts) nennt zu jedem Namen Figur, Farben und Größe. Hände und Füße bekommen ein Ziel, [Arme und Beine folgen daraus](../game/world/persona.ts). Fast alle bewegen sich nach Aufnahmen echter Menschen aus derselben Sammlung. [Der Spieler](../game/world/moves.ts) wählt zwischen Warten, Zuhören, Reden, Winken und Gehen und blendet über. Fehlt eine Datei, erscheint die ältere, im Browser modellierte Figur.

Die Dateien mit `wear-` enthalten Winterkleidung ohne Kopf: Parka, Steppmantel, Wollmantel, der Mantel des Joulupukki sowie Steppjacke und Anorak für Kinder, dazu Hosen, Stiefel und Fäustlinge. Sie sind in Blender um die Körper von Male_Adult_06, Female_Adult_01 und Male_Child_01 herum modelliert, samt Falten, Nähten, Knöpfen und Pelz. Skelett und Körpermaße stammen von diesen Figuren. Den Kopf leiht das Spiel einer anderen Datei, die Farbe steht in der Besetzung.

## Microsoft Rocketbox

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
