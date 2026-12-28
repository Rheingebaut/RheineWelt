# Exits and entries of the motorways

Made by `node tools/traffic/closed_exits.mjs <joined world> <cache folder>`; do not edit it. Run the command again after every change of
the motorways, of the roads beside them or of the edge of the world: it works from the lanes and roads of the world, not from a list.
What the game reads is `content/traffic/closed-exits.json`; how it is drawn and closed: `docs/dev/closed-exits.md`.

The rule: an exit **goes on** when a car can drive on from it, by the route finder's roads and with the traffic, into a network, which is a piece of
the roads where one gets from everywhere to everywhere, with 5 km of motorway or more in it. An entry **comes from somewhere** when one can get to
it from such a network. Everything else ends at the edge of the world, at something that stands across the road, or as a stub. "Arm" = one
of the two ends of a slip road that forks, when only this end leads nowhere. For an open slip road the length is its own.

| | go on | closed | spared | no room |
|---|---|---|---|---|
| exits | 266 | 74 | 0 | 2 |
| entries | 299 | 61 | 0 | 1 |
| carriageways | - | 20 | 0 | 0 |

155 closures stand in the world. An exit is closed behind the point where its lane has left the carriageway, an entry at the same place at its
end on the motorway, where one could turn into it the wrong way. A carriageway is closed from edge to edge at the last junction from which one gets back into a network: beacons lead
all lanes into that exit, and boards tell it 800, 400 and 200 m before.

## Carriageways that lead nowhere

| Road | Leaves or joins at (x, z) | Map way | What | How far one gets | State |
|---|---|---|---|---|---|
| A 1 | (1479, 17115) | w60328187 | carriageway | 1645 m at the edge of the world | closed |
| A 1 | (28171, -16673) | w239191367 | carriageway | 1130 m at the edge of the world | closed |
| A 3 | (272, -21472) | w256202022 | carriageway | 2597 m at the edge of the world | closed |
| A 3 | (9010, 12046) | w126500248 | carriageway | 2037 m at the edge of the world | closed |
| A 44 | (-15326, -15998) | w285028319 | carriageway | 1714 m at the edge of the world | closed |
| A 44 | (11584, -21327) | w310940710 | carriageway | 2159 m at the edge of the world | closed |
| A 52 | (-17205, -9919) | w161276037 | carriageway | 801 m at the edge of the world | closed |
| A 52 | (-4179, -14309) | w26481956 | carriageway | 2091 m at the edge of the world | closed |
| A 52 | (-739, -21155) | w4486478 | carriageway | 1722 m at the edge of the world | closed |
| A 57 | (-15864, -15260) | w285028337 | carriageway | 1758 m at the edge of the world | closed |
| A 57 | (684, 16977) | w31415356 | carriageway | 1291 m at the edge of the world | closed |
| A 59 | (-7009, -22614) | w259701147 | carriageway | 945 m at the edge of the world | closed |
| A 524 | (-8189, -22406) | w9223285 | carriageway | 312 m at the edge of the world | closed |
| B 8 | (8414, 10951) | w771624608 | carriageway | 1413 m at the edge of the world | closed |
| Chorweiler Zubringer | (74, 16626) | w887786632 | carriageway | 994 m at the edge of the world | closed |
| Chorweiler Zubringer | (221, 16116) | w328974183 | carriageway | 364 m at the edge of the world | closed |
| Industriestraße | (4237, 14293) | w219594033 | carriageway | 240 m at the edge of the world | closed |
| Industriestraße | (4976, 14868) | w219591819 | carriageway | 136 m at the edge of the world | closed |
| L 70 | (17310, -8528) | w6003462 | carriageway | 262 m as a stub | closed |
| L 74 | (16062, -8372) | w31645839 | carriageway | 996 m at the edge of the world | closed |

## Exits that lead nowhere

| Road | Leaves or joins at (x, z) | Map way | What | How far one gets | State |
|---|---|---|---|---|---|
| A 1 | (640, 17573) | w9873116 | arm of a slip road | 1025 m at the edge of the world | closed |
| A 1 | (967, 17384) | w223048394 | arm of a slip road | 1065 m at the edge of the world | closed |
| A 1 | (8822, 12895) | w129323287 | slip road | 1692 m at the edge of the world | closed |
| A 1 | (24926, 266) | w98437374 | slip road | 100 m as a stub | closed |
| A 1 | (25188, -88) | w42215876 | slip road | 72 m as a stub | closed |
| A 1 | (25680, -2439) | w1088389716 | arm of a slip road | 210 m at the edge of the world | closed |
| A 1 | (26642, -11785) | w6141001 | slip road | 86 m as a stub | closed |
| A 1 | (26712, -11838) | w51860994 | slip road | 60 m as a stub | closed |
| A 1 | (27915, -15955) | w1293591442 | slip road | 2221 m at the edge of the world | closed |
| A 3 | (-512, -22012) | w128168581 | arm of a slip road | 3738 m at the edge of the world | closed |
| A 3 | (49, -21717) | w147469300 | arm of a slip road | 3244 m at the edge of the world | closed |
| A 3 | (2189, -18976) | w580226919 | slip road | 71 m as a stub | closed |
| A 3 | (6385, -680) | w23234189 | slip road | 86 m as a stub | closed |
| A 3 | (6674, -70) | w23234188 | slip road | 46 m as a stub | closed |
| A 3 | (8109, 8084) | w990888489 | slip road | 170 m as a stub | closed |
| A 3 | (8120, 7545) | w990888493 | slip road | 87 m as a stub | closed |
| A 3 | (8386, 10981) | w35554627 | arm of a slip road | 1436 m at the edge of the world | closed |
| A 3 | (9315, 12742) | w206721981 | arm of a slip road | 1270 m at the edge of the world | closed |
| A 43 | (28242, -17189) | w4990041 | arm of a slip road | 1176 m at the edge of the world | closed |
| A 44 | (-15841, -15898) | w8161840 | arm of a slip road | 1190 m at the edge of the world | closed |
| A 44 | (-15430, -15985) | w150930570 | arm of a slip road | 1279 m at the edge of the world | closed |
| A 44 | (-6184, -13999) | w5061462 | arm of a slip road | 552 m as a stub | closed |
| A 44 | (-6095, -14160) | w24547326 | arm of a slip road | 772 m as a stub | closed |
| A 44 | (12213, -21623) | w22968047 | arm of a slip road | 1453 m at the edge of the world | closed |
| A 46 | (-14151, -3038) | w38709923 | slip road | 1381 m at the edge of the world | closed |
| A 46 | (-13875, -3294) | w224108023 | slip road up from a street | 1199 m at the edge of the world | closed |
| A 46 | (7349, -4990) | w39243603 | arm of a slip road | 137 m as a stub | closed |
| A 46 | (7526, -4977) | w668069909 | slip road up from a street | 76 m as a stub | closed |
| A 46 | (7543, -5008) | w123491177 | slip road up from a street | 91 m as a stub | closed |
| A 46 | (24355, -15220) | w115754649 | slip road | 70 m as a stub | closed |
| A 46 | (24618, -15335) | w115754652 | slip road | 45 m as a stub | closed |
| A 46 | (26023, -16429) | w109440576 | slip road | 72 m as a stub | closed |
| A 46 | (28331, -17194) | w28149100 | slip road | 894 m at the edge of the world | closed |
| A 46 | (28595, -16952) | w90500898 | arm of a slip road | 757 m at the edge of the world | closed |
| A 52 | (-17127, -10026) | w24790096 | arm of a slip road | 961 m at the edge of the world | closed |
| A 52 | (-17094, -10081) | w28031052 | slip road up from a street | 998 m at the edge of the world | closed |
| A 52 | (-4681, -13746) | w5886225 | slip road up from a street | 1620 m at the edge of the world | closed |
| A 52 | (-4639, -13740) | w85948453 | slip road up from a street | 1644 m at the edge of the world | closed |
| A 52 | (-4494, -13860) | w30671025 | arm of a slip road | 1533 m at the edge of the world | closed |
| A 52 | (-4122, -15310) | w1000320574 | slip road | 73 m as a stub | closed |
| A 52 | (-379, -21624) | w246624321 | arm of a slip road | 3423 m at the edge of the world | closed |
| A 52 | (-264, -21692) | w85973849 | arm of a slip road | 2551 m at the edge of the world | closed |
| A 57 | (-15814, -15922) | w8161837 | arm of a slip road | 1090 m at the edge of the world | closed |
| A 57 | (-15785, -16276) | w150930571 | arm of a slip road | 1465 m at the edge of the world | closed |
| A 57 | (-14091, -3706) | w278719800 | arm of a slip road | 1578 m at the edge of the world | closed |
| A 57 | (-13497, -3313) | w163585516 | slip road | 1960 m at the edge of the world | closed |
| A 57 | (-1883, 13998) | w914154091 | slip road | 73 m as a stub | closed |
| A 57 | (-1524, 14385) | w914154088 | slip road | 97 m as a stub | closed |
| A 57 | (770, 17104) | w152263984 | arm of a slip road | 1229 m at the edge of the world | closed |
| A 57 | (1021, 17438) | w4008378 | arm of a slip road | 725 m at the edge of the world | closed |
| A 59 | (4185, 8079) | w129521405 | arm of a slip road | 501 m at the edge of the world | closed |
| A 524 | (-6769, -22473) | w233209554 | arm of a slip road | 1114 m at the edge of the world | closed |
| A 535 | (12679, -21592) | w28558379 | slip road | 1267 m at the edge of the world | closed |
| A 535 | (14121, -16009) | w37452855 | arm of a slip road | 146 m at the edge of the world | closed |
| A 535 | (15826, -9866) | w24598732 | arm of a slip road | 617 m at the edge of the world | closed |
| B 1 | (-6933, -7426) | w145191598 | arm of a slip road | 57 m at something that stands across the road | closed |
| B 7 | (-8765, -10042) | w143257097 | slip road up from a street | 120 m at something that stands across the road | closed |
| B 8 | (-7601, -12700) | w7977870 | slip road | 202 m at something that stands across the road | closed |
| B 8 | (7809, 12869) | w91104333 | slip road up from a street | 800 m as a stub | closed |
| B 8 | (7873, 12875) | w531395444 | arm of a slip road | 749 m as a stub | closed |
| B 8 | (7884, 13231) | w13787496 | slip road | 373 m as a stub | closed |
| B 8 | (8006, 13016) | w27005823 | arm of a slip road | 647 m at the edge of the world | closed |
| B 8 | (8043, 12843) | w25091465 | slip road | 207 m as a stub | closed |
| B 288 | (-8085, -22494) | w39837641 | slip road up from a street | 472 m at the edge of the world | closed |
| B 288 | (-8085, -22465) | w1006377203 | slip road up from a street | 461 m at the edge of the world | closed |
| expressway | (-12704, -2994) | w91938426 | arm of a slip road | 516 m at the edge of the world | closed |
| expressway | (-12618, -3181) | w91731132 | arm of a slip road | 376 m at the edge of the world | not closed, no room: its lane never gets clear of the carriageway (0 m) |
| expressway | (-120, -22042) | w115901953 | arm of a slip road | 2021 m at the edge of the world | closed |
| expressway | (1407, 17684) | w155444221 | arm of a slip road | 178 m at the edge of the world | closed |
| expressway | (3984, 8041) | w205615993 | arm of a slip road | 292 m at the edge of the world | closed |
| Industriestraße | (4145, 14234) | w29047517 | slip road up from a street | 221 m at the edge of the world | closed |
| Industriestraße | (4904, 14883) | w25402347 | arm of a slip road | 166 m at the edge of the world | closed |
| L 288 | (8682, 11094) | w4662300 | slip road | 1108 m at the edge of the world | closed |
| L 293 | (-4716, -3224) | w149128044 | slip road up from a street | 29 m as a stub | closed |
| L 293 | (-1148, -1798) | w118071168 | arm of a slip road | 8 m at something that stands across the road | not closed, no room: the world ends where the lane begins |
| Rheinalleetunnel | (-9159, -9007) | w143653939 | slip road | 303 m at something that stands across the road | closed |

## Entries that come from nowhere

| Road | Leaves or joins at (x, z) | Map way | What | How far one gets | State |
|---|---|---|---|---|---|
| A 1 | (990, 17418) | w219698229 | arm of a slip road | 1080 m at the edge of the world | closed |
| A 1 | (1331, 17236) | w9873122 | arm of a slip road | 3122 m at the edge of the world | closed |
| A 1 | (9976, 12300) | w855329797 | slip road | 2002 m at the edge of the world | closed |
| A 1 | (24916, 255) | w353163899 | slip road | 71 m as a stub | closed |
| A 1 | (25200, -83) | w281406356 | slip road | 65 m as a stub | closed |
| A 1 | (25926, -2411) | w32618977 | arm of a slip road | 83 m at the edge of the world | closed |
| A 1 | (26416, -11655) | w294308602 | slip road | 82 m as a stub | closed |
| A 1 | (26933, -11964) | w294300761 | slip road | 54 m as a stub | closed |
| A 1 | (28192, -16862) | w862372009 | arm of a slip road | 1183 m at the edge of the world | closed |
| A 1 | (28724, -17351) | w239186304 | arm of a slip road | 316 m at the edge of the world | closed |
| A 3 | (-751, -22212) | w115901953 | slip road | 1321 m at the edge of the world | closed |
| A 3 | (-262, -21876) | w152010468 | slip road | 1198 m at the edge of the world | closed |
| A 3 | (1861, -19405) | w580227111 | slip road | 59 m as a stub | closed |
| A 3 | (6431, -619) | w62745436 | slip road | 96 m as a stub | closed |
| A 3 | (6642, -100) | w62745435 | slip road | 111 m as a stub | closed |
| A 3 | (8094, 8059) | w990888492 | slip road | 131 m as a stub | closed |
| A 3 | (8140, 7492) | w990888488 | slip road | 94 m as a stub | closed |
| A 3 | (9348, 12709) | w34565960 | arm of a slip road | 1300 m at the edge of the world | closed |
| A 44 | (-16157, -15826) | w150930571 | arm of a slip road | 1331 m at the edge of the world | closed |
| A 44 | (-15936, -15838) | w40995724 | arm of a slip road | 1087 m at the edge of the world | closed |
| A 44 | (6613, -17776) | w218608680 | slip road | 54 m as a stub | closed |
| A 44 | (10760, -19382) | w184857129 | arm of a slip road | 846 m at the edge of the world | closed |
| A 44 | (12308, -21740) | w310940725 | arm of a slip road | 1282 m at the edge of the world | closed |
| A 46 | (-13948, -3229) | w38709923 | arm of a slip road | 1088 m at the edge of the world | closed |
| A 46 | (16028, -9700) | w24599060 | arm of a slip road | 202 m at the edge of the world | closed |
| A 46 | (24318, -15223) | w285673069 | slip road | 56 m as a stub | closed |
| A 46 | (24645, -15330) | w285673070 | slip road | 55 m as a stub | not closed, no room: its lane never gets clear of the carriageway (0 m) |
| A 46 | (25755, -16272) | w285659757 | slip road | 64 m as a stub | closed |
| A 46 | (27778, -17101) | w254248292 | slip road | 1146 m at the edge of the world | closed |
| A 46 | (28075, -17179) | w5046450 | arm of a slip road | 1166 m at the edge of the world | closed |
| A 52 | (-4419, -13867) | w30144979 | arm of a slip road | 1580 m at the edge of the world | closed |
| A 52 | (-4085, -15634) | w1000320571 | slip road | 174 m as a stub | closed |
| A 52 | (-662, -21316) | w29978065 | arm of a slip road | 2472 m at the edge of the world | closed |
| A 52 | (-216, -21829) | w24615640 | arm of a slip road | 2238 m at the edge of the world | closed |
| A 52 | (-200, -21897) | w38567137 | arm of a slip road | 788 m at the edge of the world | closed |
| A 57 | (-15904, -15605) | w8161836 | arm of a slip road | 1195 m at the edge of the world | closed |
| A 57 | (-15855, -15921) | w156034368 | arm of a slip road | 1093 m at the edge of the world | closed |
| A 57 | (-14741, -5365) | w33043524 | arm of a slip road | 265 m at the edge of the world | closed |
| A 57 | (-14061, -3734) | w107295801 | arm of a slip road | 1696 m at the edge of the world | closed |
| A 57 | (-13531, -3304) | w289417585 | slip road | 1504 m at the edge of the world | closed |
| A 57 | (-13314, -3249) | w99896895 | slip road | 1727 m at the edge of the world | closed |
| A 57 | (-12847, -3037) | w556224895 | arm of a slip road | 925 m at the edge of the world | closed |
| A 57 | (-12807, -3229) | w205607291 | arm of a slip road | 894 m at the edge of the world | closed |
| A 57 | (-1799, 14079) | w914154089 | slip road | 77 m as a stub | closed |
| A 57 | (-1607, 14313) | w914154092 | slip road | 68 m as a stub | closed |
| A 57 | (1069, 17432) | w219698231 | arm of a slip road | 2930 m at the edge of the world | closed |
| A 57 | (1228, 17705) | w9873116 | arm of a slip road | 1336 m at the edge of the world | closed |
| A 59 | (4246, 8116) | w5415109 | arm of a slip road | 285 m as a stub | closed |
| A 524 | (-7287, -22522) | w124195727 | arm of a slip road | 1248 m at the edge of the world | closed |
| A 524 | (-628, -21551) | w176781327 | arm of a slip road | 2328 m at the edge of the world | closed |
| A 524 | (-355, -21745) | w128168571 | arm of a slip road | 1025 m at the edge of the world | closed |
| A 535 | (12708, -21550) | w29191797 | slip road | 1372 m at the edge of the world | closed |
| A 535 | (14129, -15897) | w29201478 | arm of a slip road | 159 m at the edge of the world | closed |
| A 542 | (4383, 7896) | w5415099 | slip road | 180 m as a stub | closed |
| B 7 | (-8925, -9929) | w230550166 | slip road | 53 m at something that stands across the road | closed |
| B 8 | (7873, 12875) | w806507313 | arm of a slip road | 609 m at the edge of the world | closed |
| B 8 | (7898, 13239) | w175817797 | slip road | 280 m at the edge of the world | closed |
| B 8 | (8006, 13016) | w13085015 | arm of a slip road | 563 m at the edge of the world | closed |
| B 8 | (8049, 12814) | w349652280 | slip road | 237 m as a stub | closed |
| L 288 | (8915, 11090) | w350069152 | arm of a slip road | 86 m at the edge of the world | closed |
| L 288 | (8964, 11165) | w119004059 | slip road | 38 m at the edge of the world | closed |
| L 293 | (-824, -1715) | w118071174 | slip road | 401 m at something that stands across the road | closed |

## Exits that go on

| Road | Leaves or joins at (x, z) | Map way | What | How far one gets | State |
|---|---|---|---|---|---|
| A 1 | (426, 17660) | w4008376 | slip road | 1160 m  | goes on |
| A 1 | (1479, 17115) | w4008375 | slip road | 714 m  | goes on |
| A 1 | (4101, 14943) | w4291891 | slip road | 881 m  | goes on |
| A 1 | (5171, 14063) | w1201129968 | slip road | 772 m  | goes on |
| A 1 | (6353, 13094) | w480751817 | slip road | 1711 m  | goes on |
| A 1 | (9053, 12777) | w134415267 | slip road | 1454 m  | goes on |
| A 1 | (9866, 12324) | w59609801 | slip road | 803 m  | goes on |
| A 1 | (18178, 8099) | w853223840 | slip road | 256 m  | goes on |
| A 1 | (18240, 7924) | w5210590 | slip road | 316 m  | goes on |
| A 1 | (22298, 2768) | w73203310 | slip road | 651 m  | goes on |
| A 1 | (22370, 2417) | w24500435 | slip road | 484 m  | goes on |
| A 1 | (25499, -7868) | w475310849 | slip road | 537 m  | goes on |
| A 1 | (25776, -2755) | w24812123 | slip road | 406 m  | goes on |
| A 1 | (25804, -2554) | w24910886 | slip road | 391 m  | goes on |
| A 1 | (25932, -7422) | w7919914 | slip road | 405 m  | goes on |
| A 1 | (26376, -4482) | w24714783 | slip road | 443 m  | goes on |
| A 1 | (26496, -4665) | w7980609 | slip road | 446 m  | goes on |
| A 1 | (27463, -14002) | w6278892 | slip road | 502 m  | goes on |
| A 1 | (27619, -13299) | w6280429 | slip road | 1229 m  | goes on |
| A 1 | (28171, -16673) | w5625816 | slip road | 706 m  | goes on |
| A 3 | (-936, -22300) | w4298356 | slip road | 1525 m  | goes on |
| A 3 | (272, -21472) | w580228677 | slip road | 1045 m  | goes on |
| A 3 | (2354, -16562) | w590264144 | slip road | 1061 m  | goes on |
| A 3 | (2441, -15492) | w579984195 | slip road | 1108 m  | goes on |
| A 3 | (3110, -9504) | w39244088 | slip road | 111 m  | goes on |
| A 3 | (3127, -9100) | w39244087 | slip road | 70 m  | goes on |
| A 3 | (3459, -11401) | w29976532 | slip road | 348 m  | goes on |
| A 3 | (3479, -11627) | w29976530 | slip road | 346 m  | goes on |
| A 3 | (4805, -5130) | w29344152 | slip road | 802 m  | goes on |
| A 3 | (5246, -3802) | w29345007 | slip road | 845 m  | goes on |
| A 3 | (7505, 3453) | w29320669 | slip road | 388 m  | goes on |
| A 3 | (7617, 3620) | w29320667 | slip road | 331 m  | goes on |
| A 3 | (7960, 4266) | w29313386 | slip road | 571 m  | goes on |
| A 3 | (8152, 5000) | w29313384 | slip road | 831 m  | goes on |
| A 3 | (8155, 10798) | w4662292 | slip road | 1176 m  | goes on |
| A 3 | (8450, 11353) | w206006997 | slip road | 1051 m  | goes on |
| A 3 | (9010, 12046) | w4008349 | slip road | 1017 m  | goes on |
| A 3 | (9386, 13045) | w34565959 | slip road | 1098 m  | goes on |
| A 43 | (28160, -17226) | w474210254 | slip road | 739 m  | goes on |
| A 43 | (28160, -17226) | w474210253 | slip road | 648 m  | goes on |
| A 43 | (28217, -17502) | w4960354 | slip road | 613 m  | goes on |
| A 44 | (-16333, -15765) | w5217020 | slip road | 706 m  | goes on |
| A 44 | (-15326, -15998) | w150930565 | slip road | 1021 m  | goes on |
| A 44 | (-14923, -16064) | w5216832 | slip road | 627 m  | goes on |
| A 44 | (-14338, -16028) | w285020312 | slip road | 384 m  | goes on |
| A 44 | (-9990, -13544) | w142742138 | slip road | 665 m  | goes on |
| A 44 | (-9578, -13335) | w142742139 | slip road | 735 m  | goes on |
| A 44 | (-8602, -13189) | w143272929 | slip road | 217 m  | goes on |
| A 44 | (-7270, -13405) | w7978402 | slip road | 412 m  | goes on |
| A 44 | (-6416, -13650) | w5061458 | slip road | 958 m  | goes on |
| A 44 | (-5887, -14420) | w142689591 | slip road | 890 m  | goes on |
| A 44 | (-4745, -15487) | w23041350 | slip road | 1637 m  | goes on |
| A 44 | (-4207, -15151) | w23041329 | slip road | 1263 m  | goes on |
| A 44 | (-3986, -14585) | w5886079 | slip road | 1371 m  | goes on |
| A 44 | (-3736, -14126) | w9639817 | slip road | 1642 m  | goes on |
| A 44 | (276, -14673) | w23040120 | slip road | 405 m  | goes on |
| A 44 | (821, -14988) | w15801860 | slip road | 391 m  | goes on |
| A 44 | (1634, -15675) | w29378669 | slip road | 402 m  | goes on |
| A 44 | (2082, -15948) | w521994019 | slip road | 898 m  | goes on |
| A 44 | (2082, -15948) | w29375536 | slip road | 544 m  | goes on |
| A 44 | (2800, -16276) | w60621033 | slip road | 605 m  | goes on |
| A 44 | (6777, -17844) | w316936289 | slip road | 393 m  | goes on |
| A 44 | (10576, -19215) | w60096801 | slip road | 348 m  | goes on |
| A 44 | (10600, -19551) | w60096571 | slip road | 300 m  | goes on |
| A 44 | (11439, -21046) | w185538606 | slip road | 335 m  | goes on |
| A 44 | (11584, -21327) | w185538603 | slip road | 1226 m  | goes on |
| A 44 | (12526, -21851) | w310940692 | slip road | 1122 m  | goes on |
| A 44 | (12977, -22212) | w185538596 | slip road | 913 m  | goes on |
| A 46 | (-14151, -3038) | w4500333 | slip road | 972 m  | goes on |
| A 46 | (-7614, -931) | w93248579 | slip road | 1293 m  | goes on |
| A 46 | (-7614, -931) | w93248587 | slip road | 1008 m  | goes on |
| A 46 | (-6990, -1409) | w26129498 | slip road | 298 m  | goes on |
| A 46 | (-6834, -1575) | w146738579 | slip road | 332 m  | goes on |
| A 46 | (-6351, -4236) | w7653201 | slip road | 795 m  | goes on |
| A 46 | (-5711, -4514) | w145417281 | slip road | 432 m  | goes on |
| A 46 | (-4250, -4612) | w10421794 | slip road | 284 m  | goes on |
| A 46 | (-3856, -4570) | w268767800 | slip road | 494 m  | goes on |
| A 46 | (-3290, -4414) | w23441484 | slip road | 434 m  | goes on |
| A 46 | (-2061, -4178) | w10153525 | slip road | 204 m  | goes on |
| A 46 | (-1711, -4159) | w10153417 | slip road | 227 m  | goes on |
| A 46 | (-727, -4159) | w23442170 | slip road | 358 m  | goes on |
| A 46 | (-88, -4113) | w990073681 | slip road | 694 m  | goes on |
| A 46 | (758, -4098) | w4912489 | slip road | 1536 m  | goes on |
| A 46 | (3030, -4239) | w15090641 | slip road | 426 m  | goes on |
| A 46 | (3682, -4303) | w143393581 | slip road | 439 m  | goes on |
| A 46 | (4633, -4374) | w227994571 | slip road | 810 m  | goes on |
| A 46 | (5670, -4683) | w29345804 | slip road | 1276 m  | goes on |
| A 46 | (7132, -4874) | w24599780 | slip road | 229 m  | goes on |
| A 46 | (7435, -4929) | w668069908 | slip road | 260 m  | goes on |
| A 46 | (11980, -5770) | w9724683 | slip road | 174 m  | goes on |
| A 46 | (12138, -5778) | w26290495 | slip road | 236 m  | goes on |
| A 46 | (15414, -7870) | w119259772 | slip road | 1292 m  | goes on |
| A 46 | (15728, -8366) | w924538521 | slip road | 1859 m  | goes on |
| A 46 | (15858, -8961) | w119259778 | slip road | 230 m  | goes on |
| A 46 | (16114, -9889) | w24561282 | slip road | 637 m  | goes on |
| A 46 | (16810, -10408) | w5192232 | slip road | 296 m  | goes on |
| A 46 | (17148, -11025) | w6193500 | slip road | 493 m  | goes on |
| A 46 | (18297, -11855) | w4991574 | slip road | 328 m  | goes on |
| A 46 | (18563, -12008) | w256204583 | slip road | 296 m  | goes on |
| A 46 | (19915, -12429) | w6062500 | slip road | 390 m  | goes on |
| A 46 | (20637, -12630) | w5980328 | slip road | 384 m  | goes on |
| A 46 | (21863, -13383) | w6193501 | slip road | 403 m  | goes on |
| A 46 | (22229, -13611) | w5212751 | slip road | 462 m  | goes on |
| A 46 | (23744, -14539) | w5193561 | slip road | 442 m  | goes on |
| A 46 | (24038, -14921) | w90497149 | slip road | 697 m  | goes on |
| A 46 | (26974, -16809) | w474210271 | slip road | 256 m  | goes on |
| A 46 | (27009, -16831) | w5051074 | slip road | 655 m  | goes on |
| A 46 | (27638, -17019) | w473733245 | slip road | 768 m  | goes on |
| A 52 | (-17549, -9966) | w161276039 | slip road | 342 m  | goes on |
| A 52 | (-17205, -9919) | w11165273 | slip road | 892 m  | goes on |
| A 52 | (-16450, -9636) | w9721676 | slip road | 1167 m  | goes on |
| A 52 | (-15303, -9196) | w23231763 | slip road | 1183 m  | goes on |
| A 52 | (-11736, -9531) | w13854803 | slip road | 469 m  | goes on |
| A 52 | (-4675, -13673) | w23403679 | slip road | 1191 m  | goes on |
| A 52 | (-4179, -14309) | w26481959 | slip road | 935 m  | goes on |
| A 52 | (-4041, -15791) | w23041371 | slip road | 542 m  | goes on |
| A 52 | (-3853, -16459) | w23041386 | slip road | 1428 m  | goes on |
| A 52 | (-3725, -16945) | w627871918 | slip road | 1936 m  | goes on |
| A 52 | (-2182, -19010) | w175467569 | slip road | 374 m  | goes on |
| A 52 | (-1834, -19300) | w6137202 | slip road | 419 m  | goes on |
| A 52 | (-739, -21155) | w246622854 | slip road | 1246 m  | goes on |
| A 57 | (-15898, -10080) | w145777309 | slip road | 1670 m  | goes on |
| A 57 | (-15865, -8680) | w4468986 | slip road | 959 m  | goes on |
| A 57 | (-15864, -15260) | w4725661 | slip road | 775 m  | goes on |
| A 57 | (-15771, -8022) | w177669213 | slip road | 415 m  | goes on |
| A 57 | (-15746, -16449) | w5217022 | slip road | 974 m  | goes on |
| A 57 | (-15582, -7562) | w73581167 | slip road | 881 m  | goes on |
| A 57 | (-15389, -13062) | w9829555 | slip road | 692 m  | goes on |
| A 57 | (-15373, -12785) | w26642930 | slip road | 645 m  | goes on |
| A 57 | (-14844, -5328) | w37548367 | slip road | 361 m  | goes on |
| A 57 | (-14841, -5269) | w23358927 | slip road | 737 m  | goes on |
| A 57 | (-14219, -3969) | w61234904 | slip road | 585 m  | goes on |
| A 57 | (-13379, -3282) | w163585518 | slip road | 393 m  | goes on |
| A 57 | (-13027, -3176) | w23416757 | slip road | 396 m  | goes on |
| A 57 | (-12824, -3139) | w4644368 | slip road | 385 m  | goes on |
| A 57 | (-11619, -2959) | w68748427 | slip road | 961 m  | goes on |
| A 57 | (-10993, -2994) | w499656734 | slip road | 629 m  | goes on |
| A 57 | (-9635, -2245) | w23393888 | slip road | 576 m  | goes on |
| A 57 | (-9392, -2119) | w4891751 | slip road | 483 m  | goes on |
| A 57 | (-8281, -536) | w146738593 | slip road | 1279 m  | goes on |
| A 57 | (-7786, 138) | w93248591 | slip road | 1037 m  | goes on |
| A 57 | (-4774, 6314) | w8177577 | slip road | 369 m  | goes on |
| A 57 | (-4124, 7470) | w24787951 | slip road | 289 m  | goes on |
| A 57 | (-2768, 11634) | w23555883 | slip road | 1321 m  | goes on |
| A 57 | (-2488, 12911) | w23455333 | slip road | 448 m  | goes on |
| A 57 | (221, 16116) | w23450700 | slip road | 122 m  | goes on |
| A 57 | (275, 16418) | w452272921 | slip road | 106 m  | goes on |
| A 57 | (684, 16977) | w5367056 | slip road | 1281 m  | goes on |
| A 59 | (-7220, -22271) | w124195736 | slip road | 775 m  | goes on |
| A 59 | (-7165, -22391) | w124195735 | slip road | 697 m  | goes on |
| A 59 | (-7009, -22614) | w124195737 | slip road | 871 m  | goes on |
| A 59 | (-6912, -22787) | w124195727 | slip road | 729 m  | goes on |
| A 59 | (167, -4061) | w141224727 | slip road | 1253 m  | goes on |
| A 59 | (330, -3710) | w4912432 | slip road | 895 m  | goes on |
| A 59 | (1108, -2672) | w24432081 | slip road | 384 m  | goes on |
| A 59 | (1146, -2583) | w23558418 | slip road | 434 m  | goes on |
| A 59 | (1505, -10) | w22338104 | slip road | 770 m  | goes on |
| A 59 | (1549, 171) | w5496012 | slip road | 364 m  | goes on |
| A 59 | (2962, 3797) | w5496005 | slip road | 378 m  | goes on |
| A 59 | (3154, 4412) | w151644590 | slip road | 364 m  | goes on |
| A 59 | (3813, 6055) | w8598072 | slip road | 628 m  | goes on |
| A 59 | (3876, 6609) | w8598073 | slip road | 669 m  | goes on |
| A 59 | (4004, 7543) | w5415106 | slip road | 566 m  | goes on |
| A 59 | (4415, 8435) | w5415110 | slip road | 597 m  | goes on |
| A 59 | (4582, 10781) | w6572224 | slip road | 445 m  | goes on |
| A 59 | (4655, 10705) | w6574390 | slip road | 248 m  | goes on |
| A 59 | (5653, 12411) | w6585446 | slip road | 1579 m  | goes on |
| A 59 | (6209, 13099) | w6585449 | slip road | 1015 m  | goes on |
| A 59 | (6426, 13286) | w8441264 | slip road | 79 m  | goes on |
| A 59 | (6426, 13286) | w208308897 | slip road | 56 m  | goes on |
| A 524 | (-8381, -22371) | w721697884 | slip road | 342 m  | goes on |
| A 524 | (-8189, -22406) | w121152590 | slip road | 305 m  | goes on |
| A 524 | (-7635, -22456) | w124195725 | slip road | 803 m  | goes on |
| A 524 | (-6569, -22394) | w328735277 | slip road | 589 m  | goes on |
| A 524 | (-5469, -22343) | w31292220 | slip road | 217 m  | goes on |
| A 524 | (-4797, -22351) | w19745213 | slip road | 568 m  | goes on |
| A 524 | (-2620, -21983) | w223893457 | slip road | 308 m  | goes on |
| A 524 | (-2450, -21980) | w4309009 | slip road | 364 m  | goes on |
| A 524 | (-754, -21584) | w61111927 | slip road | 1507 m  | goes on |
| A 524 | (-754, -21584) | w61111928 | slip road | 524 m  | goes on |
| A 535 | (12679, -21592) | w310940676 | slip road | 1480 m  | goes on |
| A 535 | (13717, -20444) | w29196815 | slip road | 209 m  | goes on |
| A 535 | (13843, -20320) | w185538611 | slip road | 278 m  | goes on |
| A 535 | (14177, -16227) | w185538620 | slip road | 629 m  | goes on |
| A 535 | (14269, -15529) | w185538623 | slip road | 847 m  | goes on |
| A 535 | (14450, -18353) | w185538618 | slip road | 406 m  | goes on |
| A 535 | (14655, -17731) | w185538615 | slip road | 333 m  | goes on |
| A 535 | (15544, -11072) | w24586628 | slip road | 288 m  | goes on |
| A 535 | (15606, -10930) | w9222343 | slip road | 182 m  | goes on |
| A 535 | (15815, -10010) | w285707946 | slip road | 681 m  | goes on |
| A 535 | (15815, -10010) | w1361281970 | slip road | 696 m  | goes on |
| A 542 | (4545, 7739) | w60696839 | slip road | 714 m  | goes on |
| A 542 | (5540, 6832) | w24434487 | slip road | 366 m  | goes on |
| A 542 | (5749, 6636) | w6294298 | slip road | 324 m  | goes on |
| A 542 | (7168, 5173) | w18328221 | slip road | 299 m  | goes on |
| A 542 | (7381, 4972) | w24434369 | slip road | 291 m  | goes on |
| A 542 | (7760, 4747) | w29313381 | slip road | 1394 m  | goes on |
| B 1 | (-10989, -3609) | w4644399 | slip road | 931 m  | goes on |
| B 1 | (-10989, -3609) | w23244888 | slip road | 747 m  | goes on |
| B 1 | (-10520, -5025) | w942665901 | slip road | 924 m  | goes on |
| B 1 | (-10081, -5449) | w7733857 | slip road | 392 m  | goes on |
| B 1 | (-7387, -7030) | w421059475 | slip road | 188 m  | goes on |
| B 1 | (-7234, -7377) | w145184708 | slip road | 181 m  | goes on |
| B 1 | (-7072, -7488) | w145191606 | slip road | 225 m  | goes on |
| B 1 | (-6927, -7727) | w145432111 | slip road | 413 m  | goes on |
| B 1 | (-6713, -8190) | w377556872 | slip road | 281 m  | goes on |
| B 1 | (-6684, -8270) | w377556870 | slip road | 216 m  | goes on |
| B 1 | (-6505, -10381) | w317923634 | slip road | 89 m  | goes on |
| B 7 | (-10981, -9337) | w5183261 | slip road | 414 m  | goes on |
| B 7 | (-9845, -9325) | w1041057461 | slip road | 459 m  | goes on |
| B 7 | (-9425, -9341) | w990517099 | slip road | 564 m  | goes on |
| B 7 | (-8908, -9926) | w143256957 | slip road | 416 m  | goes on |
| B 7 | (-8085, -10100) | w143258483 | slip road | 289 m  | goes on |
| B 8 | (-8042, -13713) | w7978395 | slip road | 317 m  | goes on |
| B 8 | (-7806, -13108) | w7978397 | slip road | 356 m  | goes on |
| B 8 | (-7630, -21116) | w124192254 | slip road | 497 m  | goes on |
| B 8 | (-7598, -20632) | w124192596 | slip road | 230 m  | goes on |
| B 8 | (-7148, -11950) | w32011182 | slip road | 550 m  | goes on |
| B 8 | (-6894, -18802) | w34341727 | slip road | 278 m  | goes on |
| B 8 | (-6638, -18467) | w35221477 | slip road | 263 m  | goes on |
| B 8 | (-6133, -17471) | w235352861 | slip road | 251 m  | goes on |
| B 8 | (-6113, -17375) | w246777274 | slip road | 245 m  | goes on |
| B 8 | (7915, 13064) | w13085015 | slip road | 422 m  | goes on |
| B 8 | (8000, 12877) | w91107250 | slip road | 337 m  | goes on |
| B 8 | (8414, 10951) | w175815867 | slip road | 571 m  | goes on |
| B 8 | (8419, 10940) | w175815866 | slip road | 558 m  | goes on |
| B 228 | (966, -468) | w18358318 | slip road | 215 m  | goes on |
| B 228 | (1293, -59) | w18729075 | slip road | 487 m  | goes on |
| B 228 | (1412, 4) | w55477397 | slip road | 388 m  | goes on |
| B 228 | (1422, -3) | w28720074 | slip road | 399 m  | goes on |
| Brüsseler Straße | (-9267, -9210) | w191803989 | slip road | 393 m  | goes on |
| Chorweiler Zubringer | (292, 16507) | w80914882 | slip road | 176 m  | goes on |
| Industriestraße | (4032, 14274) | w4291878 | slip road | 319 m  | goes on |
| Industriestraße | (4237, 14293) | w25445009 | slip road | 107 m  | goes on |
| Industriestraße | (4516, 14368) | w24678788 | slip road | 635 m  | goes on |
| Industriestraße | (4699, 14455) | w4291893 | slip road | 810 m  | goes on |
| Industriestraße | (4768, 14530) | w498404678 | slip road | 916 m  | goes on |
| Industriestraße | (4880, 14643) | w4291899 | slip road | 852 m  | goes on |
| Industriestraße | (4976, 14868) | w24678455 | slip road | 188 m  | goes on |
| L 74 | (15909, -8928) | w24838055 | slip road | 1233 m  | goes on |
| L 74 | (16062, -8372) | w18665949 | slip road | 633 m  | goes on |
| L 293 | (-6353, -4748) | w1511658300 | slip road | 1025 m  | goes on |
| L 293 | (-5545, -4245) | w327576841 | slip road | 708 m  | goes on |
| L 293 | (-4623, -3340) | w267416779 | slip road | 151 m  | goes on |
| L 293 | (-4501, -3236) | w18710295 | slip road | 234 m  | goes on |
| L 293 | (-2271, -1859) | w26516496 | slip road | 220 m  | goes on |
| L 293 | (-1556, -1849) | w20174647 | slip road | 326 m  | goes on |
| L 293 | (-799, -1725) | w28884644 | slip road | 880 m  | goes on |
| L 293 | (65, -1640) | w5496973 | slip road | 212 m  | goes on |
| L 293 | (415, -1440) | w5496398 | slip road | 258 m  | goes on |
| L 293 | (783, -764) | w5778065 | slip road | 362 m  | goes on |
| L 417 | (23018, -8852) | w473350998 | slip road | 62 m  | goes on |
| L 418 | (16573, -8270) | w31645843 | slip road | 1408 m  | goes on |
| L 418 | (16573, -8270) | w9875573 | slip road | 727 m  | goes on |
| L 418 | (19333, -7636) | w24641992 | slip road | 298 m  | goes on |
| L 418 | (19812, -7788) | w10294356 | slip road | 306 m  | goes on |
| L 418 | (20189, -8339) | w153754030 | slip road | 501 m  | goes on |
| L 418 | (20472, -8793) | w243828469 | slip road | 585 m  | goes on |
| L 418 | (20818, -8959) | w9558855 | slip road | 258 m  | goes on |
| L 418 | (21231, -9136) | w243829023 | slip road | 224 m  | goes on |
| L 418 | (22364, -9434) | w5980522 | slip road | 857 m  | goes on |
| L 418 | (22795, -9217) | w6052304 | slip road | 639 m  | goes on |
| Rheinalleetunnel | (-9192, -9105) | w187912765 | slip road | 352 m  | goes on |
| Rheinkniebrücke | (-7390, -8112) | w369743473 | slip road | 783 m  | goes on |
| Rheinkniebrücke | (-7051, -7611) | w145472746 | slip road | 868 m  | goes on |
| Rheinkniebrücke | (-6535, -7210) | w190651186 | slip road | 34 m  | goes on |

## Entries that come from somewhere

| Road | Leaves or joins at (x, z) | Map way | What | How far one gets | State |
|---|---|---|---|---|---|
| A 1 | (638, 17541) | w152263984 | slip road | 682 m  | goes on |
| A 1 | (850, 17449) | w223048394 | slip road | 714 m  | goes on |
| A 1 | (1460, 17143) | w31415387 | slip road | 1160 m  | goes on |
| A 1 | (4234, 14834) | w452469190 | slip road | 635 m  | goes on |
| A 1 | (4852, 14390) | w1453996627 | slip road | 939 m  | goes on |
| A 1 | (5300, 13963) | w25418340 | slip road | 852 m  | goes on |
| A 1 | (6673, 12984) | w152263996 | slip road | 1579 m  | goes on |
| A 1 | (7564, 13048) | w869607468 | slip road | 2245 m  | goes on |
| A 1 | (8850, 12865) | w847232781 | slip road | 1017 m  | goes on |
| A 1 | (9088, 12742) | w847224084 | slip road | 1454 m  | goes on |
| A 1 | (9495, 12539) | w191786272 | slip road | 504 m  | goes on |
| A 1 | (18162, 8093) | w23641733 | slip road | 554 m  | goes on |
| A 1 | (18257, 7929) | w26279000 | slip road | 191 m  | goes on |
| A 1 | (22326, 2607) | w26279062 | slip road | 471 m  | goes on |
| A 1 | (22350, 2567) | w82110068 | slip road | 630 m  | goes on |
| A 1 | (25664, -7658) | w475310848 | slip road | 512 m  | goes on |
| A 1 | (25737, -7610) | w117222232 | slip road | 332 m  | goes on |
| A 1 | (25791, -2526) | w1088389710 | slip road | 428 m  | goes on |
| A 1 | (25793, -2749) | w282781792 | slip road | 435 m  | goes on |
| A 1 | (26357, -4485) | w117222231 | slip road | 486 m  | goes on |
| A 1 | (26534, -4686) | w24714765 | slip road | 403 m  | goes on |
| A 1 | (27481, -13994) | w298217096 | slip road | 755 m  | goes on |
| A 1 | (27567, -13478) | w147683028 | slip road | 861 m  | goes on |
| A 1 | (28055, -16517) | w239189632 | slip road | 1076 m  | goes on |
| A 1 | (28716, -17216) | w5625815 | slip road | 1384 m  | goes on |
| A 1 | (28757, -17229) | w232990316 | slip road | 603 m  | goes on |
| A 3 | (-159, -21835) | w4298357 | slip road | 1246 m  | goes on |
| A 3 | (71, -21645) | w29207203 | slip road | 1080 m  | goes on |
| A 3 | (2347, -16115) | w29378252 | slip road | 898 m  | goes on |
| A 3 | (2360, -16484) | w322472868 | slip road | 605 m  | goes on |
| A 3 | (2398, -15625) | w579984196 | slip road | 2008 m  | goes on |
| A 3 | (3113, -9054) | w62745355 | slip road | 93 m  | goes on |
| A 3 | (3133, -9529) | w683222520 | slip road | 120 m  | goes on |
| A 3 | (3446, -11439) | w29372358 | slip road | 415 m  | goes on |
| A 3 | (3497, -11621) | w29976535 | slip road | 348 m  | goes on |
| A 3 | (3541, -11945) | w29976534 | slip road | 308 m  | goes on |
| A 3 | (4848, -5049) | w29346097 | slip road | 1083 m  | goes on |
| A 3 | (4991, -4605) | w29345008 | slip road | 845 m  | goes on |
| A 3 | (5047, -4367) | w29344155 | slip road | 802 m  | goes on |
| A 3 | (5192, -3913) | w29343721 | slip road | 810 m  | goes on |
| A 3 | (7520, 3450) | w305512199 | slip road | 411 m  | goes on |
| A 3 | (7601, 3624) | w305512198 | slip road | 429 m  | goes on |
| A 3 | (8081, 4546) | w1577632544 | slip road | 821 m  | goes on |
| A 3 | (8136, 5079) | w29313388 | slip road | 596 m  | goes on |
| A 3 | (8156, 10736) | w35554626 | slip road | 1063 m  | goes on |
| A 3 | (8241, 11023) | w26496527 | slip road | 1176 m  | goes on |
| A 3 | (9191, 12304) | w34565941 | slip road | 803 m  | goes on |
| A 3 | (9339, 12800) | w206721981 | slip road | 827 m  | goes on |
| A 3 | (9370, 13052) | w34565951 | slip road | 739 m  | goes on |
| A 43 | (28180, -17144) | w5056742 | slip road | 1322 m  | goes on |
| A 43 | (28180, -17144) | w4990041 | slip road | 913 m  | goes on |
| A 43 | (28255, -17557) | w28149100 | slip road | 1510 m  | goes on |
| A 44 | (-16321, -15779) | w285028309 | slip road | 1021 m  | goes on |
| A 44 | (-15644, -15916) | w115642188 | slip road | 706 m  | goes on |
| A 44 | (-15394, -15969) | w150930567 | slip road | 941 m  | goes on |
| A 44 | (-14894, -16082) | w5216838 | slip road | 757 m  | goes on |
| A 44 | (-14063, -15910) | w5216837 | slip road | 820 m  | goes on |
| A 44 | (-9958, -13539) | w142744298 | slip road | 812 m  | goes on |
| A 44 | (-9207, -13215) | w290483838 | slip road | 436 m  | goes on |
| A 44 | (-8644, -13203) | w290483849 | slip road | 342 m  | goes on |
| A 44 | (-7339, -13399) | w7978401 | slip road | 379 m  | goes on |
| A 44 | (-6423, -13662) | w9628551 | slip road | 684 m  | goes on |
| A 44 | (-6090, -14050) | w9631582 | slip road | 874 m  | goes on |
| A 44 | (-4718, -15500) | w115020333 | slip road | 1936 m  | goes on |
| A 44 | (-4283, -15232) | w23041342 | slip road | 2044 m  | goes on |
| A 44 | (-3840, -14295) | w23403150 | slip road | 1426 m  | goes on |
| A 44 | (-3817, -14229) | w24667372 | slip road | 1191 m  | goes on |
| A 44 | (-1756, -13609) | w23041254 | slip road | 342 m  | goes on |
| A 44 | (472, -14763) | w27401153 | slip road | 270 m  | goes on |
| A 44 | (551, -14824) | w27401152 | slip road | 333 m  | goes on |
| A 44 | (1461, -15585) | w219355986 | slip road | 701 m  | goes on |
| A 44 | (1765, -15806) | w40696980 | slip road | 1574 m  | goes on |
| A 44 | (1821, -15802) | w29378671 | slip road | 329 m  | goes on |
| A 44 | (2176, -16021) | w579984194 | slip road | 1108 m  | goes on |
| A 44 | (2828, -16276) | w60621175 | slip road | 983 m  | goes on |
| A 44 | (6724, -17806) | w507182343 | slip road | 357 m  | goes on |
| A 44 | (10575, -19323) | w60096813 | slip road | 276 m  | goes on |
| A 44 | (10640, -19598) | w23841850 | slip road | 297 m  | goes on |
| A 44 | (11561, -21330) | w310940656 | slip road | 1480 m  | goes on |
| A 44 | (12538, -21835) | w310940689 | slip road | 1054 m  | goes on |
| A 44 | (12958, -22170) | w142158923 | slip road | 744 m  | goes on |
| A 46 | (-14024, -3171) | w110264659 | slip road | 194 m  | goes on |
| A 46 | (-13999, -3433) | w59018705 | slip road | 673 m  | goes on |
| A 46 | (-13999, -3433) | w278719800 | slip road | 585 m  | goes on |
| A 46 | (-7738, -809) | w93248586 | slip road | 1037 m  | goes on |
| A 46 | (-7738, -809) | w146738592 | slip road | 1279 m  | goes on |
| A 46 | (-7009, -1416) | w93131654 | slip road | 262 m  | goes on |
| A 46 | (-6838, -1547) | w176229361 | slip road | 313 m  | goes on |
| A 46 | (-6373, -4237) | w239242545 | slip road | 559 m  | goes on |
| A 46 | (-6109, -4460) | w23430829 | slip road | 708 m  | goes on |
| A 46 | (-5528, -4524) | w23431667 | slip road | 1025 m  | goes on |
| A 46 | (-4354, -4642) | w27097484 | slip road | 507 m  | goes on |
| A 46 | (-3799, -4547) | w23441339 | slip road | 319 m  | goes on |
| A 46 | (-3239, -4374) | w23441485 | slip road | 440 m  | goes on |
| A 46 | (-1923, -4180) | w203422490 | slip road | 243 m  | goes on |
| A 46 | (-1896, -4160) | w166627339 | slip road | 228 m  | goes on |
| A 46 | (-655, -4168) | w166961854 | slip road | 247 m  | goes on |
| A 46 | (-509, -4156) | w110447985 | slip road | 1069 m  | goes on |
| A 46 | (317, -4088) | w110447986 | slip road | 852 m  | goes on |
| A 46 | (892, -4087) | w989297806 | slip road | 895 m  | goes on |
| A 46 | (2941, -4250) | w15090642 | slip road | 395 m  | goes on |
| A 46 | (3274, -4257) | w23804663 | slip road | 360 m  | goes on |
| A 46 | (3414, -4283) | w25702578 | slip road | 367 m  | goes on |
| A 46 | (3661, -4285) | w8403244 | slip road | 301 m  | goes on |
| A 46 | (4491, -4365) | w319886646 | slip road | 988 m  | goes on |
| A 46 | (4853, -4440) | w49162241 | slip road | 856 m  | goes on |
| A 46 | (5431, -4606) | w29345366 | slip road | 835 m  | goes on |
| A 46 | (5748, -4687) | w319906903 | slip road | 1275 m  | goes on |
| A 46 | (7239, -4904) | w123491176 | slip road | 275 m  | goes on |
| A 46 | (7367, -4903) | w24599786 | slip road | 209 m  | goes on |
| A 46 | (11763, -5767) | w167641860 | slip road | 208 m  | goes on |
| A 46 | (12395, -5885) | w28377594 | slip road | 282 m  | goes on |
| A 46 | (15357, -7828) | w10237526 | slip road | 1408 m  | goes on |
| A 46 | (15846, -8684) | w102834929 | slip road | 269 m  | goes on |
| A 46 | (15875, -9317) | w473919727 | slip road | 696 m  | goes on |
| A 46 | (16063, -9793) | w37121964 | slip road | 1510 m  | goes on |
| A 46 | (16733, -10327) | w9778581 | slip road | 366 m  | goes on |
| A 46 | (16930, -10693) | w6054887 | slip road | 295 m  | goes on |
| A 46 | (18332, -11893) | w5982605 | slip road | 298 m  | goes on |
| A 46 | (18529, -11981) | w285689972 | slip road | 317 m  | goes on |
| A 46 | (19908, -12439) | w6009085 | slip road | 409 m  | goes on |
| A 46 | (20641, -12619) | w61431422 | slip road | 404 m  | goes on |
| A 46 | (22093, -13532) | w474210296 | slip road | 382 m  | goes on |
| A 46 | (22277, -13626) | w25762523 | slip road | 332 m  | goes on |
| A 46 | (23928, -14718) | w296767617 | slip road | 631 m  | goes on |
| A 46 | (23993, -14786) | w5193565 | slip road | 455 m  | goes on |
| A 46 | (26734, -16759) | w302568443 | slip road | 655 m  | goes on |
| A 46 | (27302, -16896) | w5005943 | slip road | 315 m  | goes on |
| A 46 | (28331, -17194) | w5051081 | slip road | 1088 m  | goes on |
| A 46 | (28372, -17168) | w4991655 | slip road | 768 m  | goes on |
| A 52 | (-17496, -9971) | w327942675 | slip road | 892 m  | goes on |
| A 52 | (-17311, -9930) | w327942678 | slip road | 265 m  | goes on |
| A 52 | (-16402, -9628) | w289530717 | slip road | 1183 m  | goes on |
| A 52 | (-15374, -9201) | w1346237231 | slip road | 1167 m  | goes on |
| A 52 | (-11731, -9548) | w290670805 | slip road | 480 m  | goes on |
| A 52 | (-4778, -13605) | w990517093 | slip road | 1371 m  | goes on |
| A 52 | (-4185, -14244) | w261103071 | slip road | 773 m  | goes on |
| A 52 | (-4025, -15886) | w23402753 | slip road | 1106 m  | goes on |
| A 52 | (-3815, -16586) | w6193571 | slip road | 1936 m  | goes on |
| A 52 | (-2082, -19111) | w286671902 | slip road | 283 m  | goes on |
| A 52 | (-1982, -19162) | w286671903 | slip road | 395 m  | goes on |
| A 52 | (-766, -21145) | w286276951 | slip road | 1525 m  | goes on |
| A 52 | (-300, -21757) | w152010477 | slip road | 1045 m  | goes on |
| A 52 | (12, -22131) | w240382841 | slip road | 1469 m  | goes on |
| A 57 | (-15903, -15491) | w150930566 | slip road | 974 m  | goes on |
| A 57 | (-15891, -9218) | w23231524 | slip road | 863 m  | goes on |
| A 57 | (-15887, -8849) | w289530729 | slip road | 1035 m  | goes on |
| A 57 | (-15884, -9985) | w289527674 | slip road | 1086 m  | goes on |
| A 57 | (-15879, -9534) | w23231519 | slip road | 855 m  | goes on |
| A 57 | (-15817, -16029) | w8161837 | slip road | 775 m  | goes on |
| A 57 | (-15785, -16195) | w150930570 | slip road | 573 m  | goes on |
| A 57 | (-15721, -7923) | w11165491 | slip road | 881 m  | goes on |
| A 57 | (-15683, -7762) | w327942699 | slip road | 376 m  | goes on |
| A 57 | (-15391, -12809) | w48433581 | slip road | 692 m  | goes on |
| A 57 | (-15373, -13056) | w9829288 | slip road | 645 m  | goes on |
| A 57 | (-14921, -5542) | w150942841 | slip road | 713 m  | goes on |
| A 57 | (-14766, -5057) | w290063722 | slip road | 737 m  | goes on |
| A 57 | (-14108, -3803) | w25609212 | slip road | 972 m  | goes on |
| A 57 | (-13720, -3361) | w137007138 | slip road | 485 m  | goes on |
| A 57 | (-13023, -3190) | w145773595 | slip road | 450 m  | goes on |
| A 57 | (-12828, -3125) | w327986683 | slip road | 372 m  | goes on |
| A 57 | (-11463, -3040) | w23244811 | slip road | 747 m  | goes on |
| A 57 | (-10921, -2897) | w5087356 | slip road | 931 m  | goes on |
| A 57 | (-9974, -2395) | w23393887 | slip road | 786 m  | goes on |
| A 57 | (-9410, -2112) | w4891797 | slip road | 576 m  | goes on |
| A 57 | (-8423, -797) | w506566384 | slip road | 1008 m  | goes on |
| A 57 | (-7989, -103) | w372550166 | slip road | 1293 m  | goes on |
| A 57 | (-4834, 6139) | w148842401 | slip road | 358 m  | goes on |
| A 57 | (-4019, 7618) | w24787956 | slip road | 335 m  | goes on |
| A 57 | (-2749, 11718) | w292075440 | slip road | 608 m  | goes on |
| A 57 | (-2635, 12489) | w49211617 | slip road | 372 m  | goes on |
| A 57 | (418, 16630) | w80914885 | slip road | 176 m  | goes on |
| A 57 | (646, 16904) | w160130828 | slip road | 977 m  | goes on |
| A 57 | (872, 17200) | w5367060 | slip road | 1015 m  | goes on |
| A 57 | (1402, 17911) | w159182255 | slip road | 1181 m  | goes on |
| A 59 | (-7250, -22236) | w124195728 | slip road | 552 m  | goes on |
| A 59 | (-7134, -22420) | w124195733 | slip road | 998 m  | goes on |
| A 59 | (-7031, -22599) | w124195729 | slip road | 871 m  | goes on |
| A 59 | (-6898, -22786) | w233209554 | slip road | 589 m  | goes on |
| A 59 | (121, -4063) | w141224728 | slip road | 891 m  | goes on |
| A 59 | (358, -3604) | w961053473 | slip road | 694 m  | goes on |
| A 59 | (1156, -2367) | w166961849 | slip road | 305 m  | goes on |
| A 59 | (1511, -124) | w511515464 | slip road | 292 m  | goes on |
| A 59 | (1578, 312) | w18729075 | slip road | 487 m  | goes on |
| A 59 | (3009, 4029) | w34083950 | slip road | 621 m  | goes on |
| A 59 | (3067, 4190) | w5496010 | slip road | 249 m  | goes on |
| A 59 | (3836, 6280) | w5412816 | slip road | 628 m  | goes on |
| A 59 | (3854, 6339) | w8598074 | slip road | 669 m  | goes on |
| A 59 | (4031, 7598) | w409991107 | slip road | 847 m  | goes on |
| A 59 | (4406, 8443) | w292075431 | slip road | 1420 m  | goes on |
| A 59 | (4497, 10930) | w6572221 | slip road | 445 m  | goes on |
| A 59 | (4786, 10509) | w6574385 | slip road | 294 m  | goes on |
| A 59 | (5906, 12697) | w208308893 | slip road | 1711 m  | goes on |
| A 59 | (6311, 13251) | w22616358 | slip road | 1857 m  | goes on |
| A 59 | (6477, 13263) | w208308897 | slip road | 56 m  | goes on |
| A 524 | (-8349, -22387) | w234073731 | slip road | 310 m  | goes on |
| A 524 | (-8226, -22387) | w234073730 | slip road | 329 m  | goes on |
| A 524 | (-7532, -22483) | w328735278 | slip road | 729 m  | goes on |
| A 524 | (-6835, -22462) | w225006158 | slip road | 803 m  | goes on |
| A 524 | (-6519, -22362) | w328735275 | slip road | 775 m  | goes on |
| A 524 | (-5018, -22379) | w9812657 | slip road | 249 m  | goes on |
| A 524 | (-5017, -22391) | w5032306 | slip road | 528 m  | goes on |
| A 524 | (-2710, -22005) | w4278161 | slip road | 359 m  | goes on |
| A 524 | (-2385, -21960) | w4309003 | slip road | 350 m  | goes on |
| A 524 | (-783, -21614) | w234748204 | slip road | 1557 m  | goes on |
| A 524 | (-783, -21614) | w4838155 | slip road | 835 m  | goes on |
| A 535 | (12708, -21550) | w310940695 | slip road | 1182 m  | goes on |
| A 535 | (13708, -20476) | w310940770 | slip road | 227 m  | goes on |
| A 535 | (13843, -20302) | w310940772 | slip road | 201 m  | goes on |
| A 535 | (14211, -16360) | w310940810 | slip road | 384 m  | goes on |
| A 535 | (14226, -15625) | w310940807 | slip road | 629 m  | goes on |
| A 535 | (14579, -18001) | w310940811 | slip road | 248 m  | goes on |
| A 535 | (14658, -17537) | w310940808 | slip road | 457 m  | goes on |
| A 535 | (15457, -11349) | w118377123 | slip road | 312 m  | goes on |
| A 535 | (15595, -10927) | w9222131 | slip road | 271 m  | goes on |
| A 535 | (15811, -10144) | w34132313 | slip road | 620 m  | goes on |
| A 535 | (15811, -10144) | w9622203 | slip road | 1859 m  | goes on |
| A 542 | (4383, 7896) | w245107630 | slip road | 597 m  | goes on |
| A 542 | (5553, 6802) | w947447364 | slip road | 385 m  | goes on |
| A 542 | (5776, 6631) | w1262651091 | slip road | 339 m  | goes on |
| A 542 | (7206, 5118) | w24434370 | slip road | 368 m  | goes on |
| A 542 | (7355, 5009) | w18328184 | slip road | 302 m  | goes on |
| A 542 | (7754, 4735) | w29313386 | slip road | 571 m  | goes on |
| A 542 | (8139, 4568) | w29313384 | slip road | 831 m  | goes on |
| A 542 | (8139, 4568) | w29171360 | slip road | 1394 m  | goes on |
| B 1 | (-11008, -3553) | w499656737 | slip road | 961 m  | goes on |
| B 1 | (-11008, -3553) | w314655112 | slip road | 629 m  | goes on |
| B 1 | (-10527, -5041) | w4703718 | slip road | 388 m  | goes on |
| B 1 | (-9979, -5419) | w159920748 | slip road | 924 m  | goes on |
| B 1 | (-7396, -7037) | w421059476 | slip road | 196 m  | goes on |
| B 1 | (-7239, -7359) | w145757728 | slip road | 169 m  | goes on |
| B 1 | (-7103, -7474) | w145184705 | slip road | 609 m  | goes on |
| B 1 | (-6921, -7724) | w145432016 | slip road | 580 m  | goes on |
| B 1 | (-6759, -8097) | w377556869 | slip road | 266 m  | goes on |
| B 1 | (-6479, -10413) | w317923634 | slip road | 89 m  | goes on |
| B 7 | (-11020, -9333) | w85943638 | slip road | 383 m  | goes on |
| B 7 | (-9985, -9326) | w800035680 | slip road | 564 m  | goes on |
| B 7 | (-9160, -9529) | w191807503 | slip road | 393 m  | goes on |
| B 7 | (-8111, -10067) | w157966362 | slip road | 320 m  | goes on |
| B 8 | (-8117, -13947) | w290483846 | slip road | 903 m  | goes on |
| B 8 | (-7811, -13077) | w290483850 | slip road | 680 m  | goes on |
| B 8 | (-7610, -21083) | w124192253 | slip road | 216 m  | goes on |
| B 8 | (-7609, -20623) | w35221466 | slip road | 497 m  | goes on |
| B 8 | (-7561, -12647) | w7977868 | slip road | 216 m  | goes on |
| B 8 | (-7320, -12443) | w40926862 | slip road | 550 m  | goes on |
| B 8 | (-7167, -12062) | w4807408 | slip road | 285 m  | goes on |
| B 8 | (-6816, -18668) | w114440346 | slip road | 248 m  | goes on |
| B 8 | (-6746, -18590) | w114440349 | slip road | 237 m  | goes on |
| B 8 | (-6125, -17317) | w235352860 | slip road | 226 m  | goes on |
| B 8 | (-6122, -17486) | w232146779 | slip road | 251 m  | goes on |
| B 8 | (7908, 13035) | w197767689 | slip road | 229 m  | goes on |
| B 8 | (7967, 12941) | w27005823 | slip road | 594 m  | goes on |
| B 8 | (8414, 10951) | w49164854 | slip road | 605 m  | goes on |
| B 8 | (8419, 10940) | w175815867 | slip road | 617 m  | goes on |
| B 8 | (8440, 10971) | w35554627 | slip road | 619 m  | goes on |
| B 228 | (962, -512) | w6277590 | slip road | 253 m  | goes on |
| B 228 | (1412, 4) | w28720074 | slip road | 382 m  | goes on |
| B 228 | (1422, -3) | w55477396 | slip road | 371 m  | goes on |
| Brüsseler Straße | (-9394, -9260) | w800035687 | slip road | 459 m  | goes on |
| Chorweiler Zubringer | (170, 16058) | w23450700 | slip road | 122 m  | goes on |
| Chorweiler Zubringer | (220, 16327) | w452272921 | slip road | 106 m  | goes on |
| Industriestraße | (4109, 14274) | w29047517 | slip road | 110 m  | goes on |
| Industriestraße | (4259, 14310) | w25445451 | slip road | 271 m  | goes on |
| Industriestraße | (4507, 14352) | w25385099 | slip road | 772 m  | goes on |
| Industriestraße | (4637, 14425) | w4291892 | slip road | 1034 m  | goes on |
| Industriestraße | (4788, 14533) | w25384955 | slip road | 1261 m  | goes on |
| Industriestraße | (4879, 14662) | w25384981 | slip road | 881 m  | goes on |
| Industriestraße | (4929, 14724) | w363777338 | slip road | 233 m  | goes on |
| L 74 | (15905, -8597) | w473919723 | slip road | 369 m  | goes on |
| L 74 | (15907, -9338) | w473919728 | slip road | 681 m  | goes on |
| L 74 | (15907, -9338) | w24599302 | slip road | 637 m  | goes on |
| L 74 | (15909, -8928) | w102834928 | slip road | 627 m  | goes on |
| L 74 | (15958, -8539) | w24533647 | slip road | 727 m  | goes on |
| L 288 | (8796, 11131) | w304464994 | slip road | 433 m  | goes on |
| L 293 | (-6573, -5353) | w466070923 | slip road | 90 m  | goes on |
| L 293 | (-6573, -5353) | w466070924 | slip road | 134 m  | goes on |
| L 293 | (-6369, -4820) | w340415235 | slip road | 795 m  | goes on |
| L 293 | (-6135, -4552) | w24621587 | slip road | 432 m  | goes on |
| L 293 | (-5734, -4395) | w233961098 | slip road | 668 m  | goes on |
| L 293 | (-4885, -3601) | w1512161314 | slip road | 538 m  | goes on |
| L 293 | (-4492, -3193) | w422495259 | slip road | 239 m  | goes on |
| L 293 | (-2341, -1860) | w259614922 | slip road | 287 m  | goes on |
| L 293 | (-1662, -1889) | w259648589 | slip road | 880 m  | goes on |
| L 293 | (104, -1644) | w26586287 | slip road | 320 m  | goes on |
| L 293 | (448, -1374) | w343242456 | slip road | 224 m  | goes on |
| L 293 | (811, -698) | w259813464 | slip road | 329 m  | goes on |
| L 418 | (16588, -8262) | w9555558 | slip road | 1292 m  | goes on |
| L 418 | (16588, -8262) | w24615293 | slip road | 633 m  | goes on |
| L 418 | (19604, -7684) | w253808096 | slip road | 262 m  | goes on |
| L 418 | (19817, -7776) | w739856530 | slip road | 243 m  | goes on |
| L 418 | (20177, -8338) | w581962655 | slip road | 585 m  | goes on |
| L 418 | (20430, -8756) | w172437959 | slip road | 501 m  | goes on |
| L 418 | (20775, -8949) | w69195817 | slip road | 513 m  | goes on |
| L 418 | (21293, -9162) | w741991702 | slip road | 259 m  | goes on |
| L 418 | (22332, -9445) | w1255724731 | slip road | 857 m  | goes on |
| L 418 | (22793, -9194) | w60888882 | slip road | 535 m  | goes on |
| Rheinkniebrücke | (-7369, -8062) | w151250775 | slip road | 783 m  | goes on |
| Rheinkniebrücke | (-6781, -7398) | w145191672 | slip road | 374 m  | goes on |
| Rheinkniebrücke | (-6781, -7398) | w623203603 | slip road | 184 m  | goes on |
