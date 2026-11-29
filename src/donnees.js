/* Calculette Gaines de ventilation : valeurs relevées dans les textes de référence, chacune avec sa
   source. Fichier généré depuis le relevé du 2026-11-29 (scratchpad, gen_donnees_js.py) ; à
   modifier ici en citant le texte si une valeur change. */
(function (racine) {
  "use strict";
  const D = {
   "AIR": {
    "viscosite": 1.505e-05,
    "viscositeDynamique": 1.806e-05,
    "masseVolumique": 1.2,
    "source": "viscosité dynamique de l'air de référence (20 °C, 1,806·10⁻⁵ kg/(m.s)) : NF EN 12599 (octobre 2026), annexe I, tableau I.1 ; masse volumique 1,2 kg/m³ : NF DTU 68.3 P1-1-1 (juin 2013), § A.1"
   },
   "K_DTU": {
    "lisse": {
     "k": 3000000.0,
     "nom": "tôle spiralée, agrafée et autres conduits lisses"
    },
    "beton": {
     "k": 5000000.0,
     "nom": "béton"
    },
    "flexible": {
     "k": 9000000.0,
     "nom": "flexible"
    },
    "source": "NF DTU 68.3 P1-1-1 (juin 2013), § A.2.1"
   },
   "VITESSES_DTU": {
    "terminal": 4,
    "colonne": 5,
    "principal": 6,
    "source": "NF DTU 68.3 P1-1-1 (juin 2013), § 5.2"
   },
   "EN1506": {
    "recommandes": [
     63,
     80,
     100,
     125,
     160,
     200,
     250,
     315,
     400,
     500,
     630,
     800,
     1000,
     1250
    ],
    "complementaires": [
     150,
     300,
     355,
     450,
     560,
     710,
     900,
     1120
    ],
    "source": "NF EN 1506 (septembre 2007), § 4, tableau 1"
   },
   "EN1505": {
    "sections": [
     [
      200,
      100
     ],
     [
      200,
      150
     ],
     [
      200,
      200
     ],
     [
      250,
      100
     ],
     [
      250,
      150
     ],
     [
      250,
      200
     ],
     [
      250,
      250
     ],
     [
      300,
      100
     ],
     [
      300,
      150
     ],
     [
      300,
      200
     ],
     [
      300,
      250
     ],
     [
      300,
      300
     ],
     [
      400,
      100
     ],
     [
      400,
      150
     ],
     [
      400,
      200
     ],
     [
      400,
      250
     ],
     [
      400,
      300
     ],
     [
      400,
      400
     ],
     [
      500,
      150
     ],
     [
      500,
      200
     ],
     [
      500,
      250
     ],
     [
      500,
      300
     ],
     [
      500,
      400
     ],
     [
      500,
      500
     ],
     [
      600,
      150
     ],
     [
      600,
      200
     ],
     [
      600,
      250
     ],
     [
      600,
      300
     ],
     [
      600,
      400
     ],
     [
      600,
      500
     ],
     [
      600,
      600
     ],
     [
      800,
      200
     ],
     [
      800,
      250
     ],
     [
      800,
      300
     ],
     [
      800,
      400
     ],
     [
      800,
      500
     ],
     [
      800,
      600
     ],
     [
      800,
      800
     ],
     [
      1000,
      250
     ],
     [
      1000,
      300
     ],
     [
      1000,
      400
     ],
     [
      1000,
      500
     ],
     [
      1000,
      600
     ],
     [
      1000,
      800
     ],
     [
      1000,
      1000
     ],
     [
      1200,
      300
     ],
     [
      1200,
      400
     ],
     [
      1200,
      500
     ],
     [
      1200,
      600
     ],
     [
      1200,
      800
     ],
     [
      1200,
      1000
     ],
     [
      1200,
      1200
     ],
     [
      1400,
      400
     ],
     [
      1400,
      500
     ],
     [
      1400,
      600
     ],
     [
      1400,
      800
     ],
     [
      1400,
      1000
     ],
     [
      1400,
      1200
     ],
     [
      1600,
      400
     ],
     [
      1600,
      500
     ],
     [
      1600,
      600
     ],
     [
      1600,
      800
     ],
     [
      1600,
      1000
     ],
     [
      1600,
      1200
     ],
     [
      1800,
      500
     ],
     [
      1800,
      600
     ],
     [
      1800,
      800
     ],
     [
      1800,
      1000
     ],
     [
      1800,
      1200
     ],
     [
      2000,
      500
     ],
     [
      2000,
      600
     ],
     [
      2000,
      800
     ],
     [
      2000,
      1000
     ],
     [
      2000,
      1200
     ]
    ],
    "source": "NF EN 1505 (octobre 1998), tableau 1"
   },
   "ANCIEN": {
    "circulaire": [
     {
      "d": 125,
      "oblongs": [],
      "q": [
       135,
       160,
       180
      ]
     },
     {
      "d": 160,
      "oblongs": [
       [
        360,
        80
       ]
      ],
      "q": [
       220,
       260,
       300
      ]
     },
     {
      "d": 200,
      "oblongs": [
       [
        350,
        100
       ],
       [
        325,
        130
       ]
      ],
      "q": [
       380,
       420,
       510
      ]
     },
     {
      "d": 250,
      "oblongs": [
       [
        490,
        130
       ],
       [
        410,
        165
       ],
       [
        450,
        100
       ],
       [
        425,
        130
       ]
      ],
      "q": [
       650,
       730,
       910
      ]
     },
     {
      "d": 315,
      "oblongs": [
       [
        475,
        165
       ],
       [
        545,
        165
       ]
      ],
      "q": [
       1200,
       1380,
       1750
      ]
     },
     {
      "d": 355,
      "oblongs": [
       [
        700,
        165
       ],
       [
        515,
        215
       ]
      ],
      "q": [
       1665,
       1930,
       2450
      ]
     },
     {
      "d": 400,
      "oblongs": [
       [
        675,
        215
       ]
      ],
      "q": [
       2250,
       2680,
       3300
      ]
     },
     {
      "d": 450,
      "oblongs": [
       [
        880,
        215
       ],
       [
        645,
        265
       ],
       [
        620,
        320
       ]
      ],
      "q": [
       3000,
       3630,
       4500
      ]
     },
     {
      "d": 500,
      "oblongs": [
       [
        850,
        265
       ],
       [
        975,
        265
       ],
       [
        820,
        320
       ]
      ],
      "q": [
       3950,
       4750,
       6000
      ]
     },
     {
      "d": 560,
      "oblongs": [
       [
        950,
        320
       ]
      ],
      "q": [
       5250,
       6370,
       8000
      ]
     },
     {
      "d": 630,
      "oblongs": [
       [
        765,
        415
       ],
       [
        895,
        415
       ]
      ],
      "q": [
       7000,
       8640,
       11500
      ]
     },
     {
      "d": 710,
      "oblongs": [
       [
        1030,
        415
       ],
       [
        835,
        515
       ]
      ],
      "q": [
       9750,
       12450,
       15500
      ]
     },
     {
      "d": 800,
      "oblongs": [
       [
        975,
        515
       ],
       [
        1130,
        515
       ]
      ],
      "q": [
       12970,
       16340,
       20000
      ]
     },
     {
      "d": 900,
      "oblongs": [],
      "q": [
       17000,
       21780,
       27000
      ]
     },
     {
      "d": 1000,
      "oblongs": [],
      "q": [
       22050,
       28150,
       35000
      ]
     }
    ],
    "rectangulaire": [
     {
      "l": 100,
      "h": 50,
      "q": [
       50,
       60,
       70
      ]
     },
     {
      "l": 100,
      "h": 100,
      "q": [
       100,
       120,
       140
      ]
     },
     {
      "l": 150,
      "h": 75,
      "q": [
       150,
       180,
       215
      ]
     },
     {
      "l": 150,
      "h": 100,
      "q": [
       150,
       180,
       215
      ]
     },
     {
      "l": 150,
      "h": 150,
      "q": [
       235,
       265,
       310
      ]
     },
     {
      "l": 200,
      "h": 100,
      "q": [
       200,
       240,
       280
      ]
     },
     {
      "l": 200,
      "h": 150,
      "q": [
       310,
       350,
       430
      ]
     },
     {
      "l": 200,
      "h": 200,
      "q": [
       480,
       540,
       670
      ]
     },
     {
      "l": 250,
      "h": 125,
      "q": [
       330,
       360,
       450
      ]
     },
     {
      "l": 250,
      "h": 150,
      "q": [
       420,
       465,
       580
      ]
     },
     {
      "l": 250,
      "h": 200,
      "q": [
       650,
       740,
       920
      ]
     },
     {
      "l": 250,
      "h": 250,
      "q": [
       820,
       945,
       1210
      ]
     },
     {
      "l": 300,
      "h": 150,
      "q": [
       510,
       575,
       720
      ]
     },
     {
      "l": 300,
      "h": 200,
      "q": [
       800,
       915,
       1170
      ]
     },
     {
      "l": 300,
      "h": 250,
      "q": [
       1030,
       1200,
       1485
      ]
     },
     {
      "l": 300,
      "h": 300,
      "q": [
       1390,
       1605,
       2010
      ]
     },
     {
      "l": 350,
      "h": 175,
      "q": [
       785,
       895,
       1145
      ]
     },
     {
      "l": 350,
      "h": 200,
      "q": [
       985,
       1150,
       1435
      ]
     },
     {
      "l": 350,
      "h": 250,
      "q": [
       1290,
       1470,
       1860
      ]
     },
     {
      "l": 350,
      "h": 300,
      "q": [
       1720,
       1995,
       2565
      ]
     },
     {
      "l": 350,
      "h": 350,
      "q": [
       2030,
       2430,
       3010
      ]
     },
     {
      "l": 400,
      "h": 200,
      "q": [
       1160,
       1335,
       1570
      ]
     },
     {
      "l": 400,
      "h": 250,
      "q": [
       1470,
       1720,
       2175
      ]
     },
     {
      "l": 400,
      "h": 300,
      "q": [
       1995,
       2375,
       2950
      ]
     },
     {
      "l": 400,
      "h": 350,
      "q": [
       2400,
       2817,
       3560
      ]
     },
     {
      "l": 400,
      "h": 400,
      "q": [
       2830,
       3365,
       4240
      ]
     },
     {
      "l": 450,
      "h": 225,
      "q": [
       1480,
       1735,
       2200
      ]
     },
     {
      "l": 450,
      "h": 250,
      "q": [
       1695,
       1960,
       2520
      ]
     },
     {
      "l": 450,
      "h": 300,
      "q": [
       2320,
       2730,
       3430
      ]
     },
     {
      "l": 450,
      "h": 350,
      "q": [
       2750,
       3245,
       4080
      ]
     },
     {
      "l": 450,
      "h": 400,
      "q": [
       3245,
       3870,
       4890
      ]
     },
     {
      "l": 450,
      "h": 450,
      "q": [
       3750,
       4500,
       5690
      ]
     },
     {
      "l": 500,
      "h": 250,
      "q": [
       1930,
       2290,
       2870
      ]
     },
     {
      "l": 500,
      "h": 300,
      "q": [
       2660,
       3120,
       3935
      ]
     },
     {
      "l": 500,
      "h": 350,
      "q": [
       3120,
       3740,
       4720
      ]
     },
     {
      "l": 500,
      "h": 400,
      "q": [
       3725,
       4470,
       5650
      ]
     },
     {
      "l": 500,
      "h": 450,
      "q": [
       4300,
       5180,
       6670
      ]
     },
     {
      "l": 500,
      "h": 500,
      "q": [
       4995,
       6030,
       7670
      ]
     },
     {
      "l": 550,
      "h": 275,
      "q": [
       2545,
       2960,
       3765
      ]
     },
     {
      "l": 550,
      "h": 300,
      "q": [
       2930,
       3510,
       4425
      ]
     },
     {
      "l": 550,
      "h": 350,
      "q": [
       3505,
       4175,
       5235
      ]
     },
     {
      "l": 550,
      "h": 400,
      "q": [
       4140,
       5000,
       6330
      ]
     },
     {
      "l": 550,
      "h": 450,
      "q": [
       4810,
       5820,
       7390
      ]
     },
     {
      "l": 550,
      "h": 500,
      "q": [
       5610,
       6790,
       8620
      ]
     },
     {
      "l": 550,
      "h": 550,
      "q": [
       6170,
       7550,
       9580
      ]
     },
     {
      "l": 600,
      "h": 300,
      "q": [
       3290,
       3910,
       4995
      ]
     },
     {
      "l": 600,
      "h": 350,
      "q": [
       3890,
       4690,
       5925
      ]
     },
     {
      "l": 600,
      "h": 400,
      "q": [
       4642,
       5615,
       7100
      ]
     },
     {
      "l": 600,
      "h": 450,
      "q": [
       5390,
       6555,
       8310
      ]
     },
     {
      "l": 600,
      "h": 500,
      "q": [
       6255,
       7655,
       9715
      ]
     },
     {
      "l": 600,
      "h": 550,
      "q": [
       6915,
       8500,
       10935
      ]
     },
     {
      "l": 600,
      "h": 600,
      "q": [
       7670,
       9450,
       12240
      ]
     },
     {
      "l": 650,
      "h": 325,
      "q": [
       3825,
       4600,
       5830
      ]
     },
     {
      "l": 650,
      "h": 350,
      "q": [
       4180,
       5000,
       6360
      ]
     },
     {
      "l": 650,
      "h": 400,
      "q": [
       4950,
       6000,
       7650
      ]
     },
     {
      "l": 650,
      "h": 450,
      "q": [
       5740,
       7000,
       9000
      ]
     },
     {
      "l": 650,
      "h": 500,
      "q": [
       6680,
       8200,
       10580
      ]
     },
     {
      "l": 650,
      "h": 550,
      "q": [
       7400,
       9120,
       11890
      ]
     },
     {
      "l": 650,
      "h": 600,
      "q": [
       8180,
       10140,
       13190
      ]
     },
     {
      "l": 650,
      "h": 650,
      "q": [
       8950,
       11260,
       14230
      ]
     },
     {
      "l": 700,
      "h": 350,
      "q": [
       4550,
       5520,
       6000
      ]
     },
     {
      "l": 700,
      "h": 400,
      "q": [
       5430,
       6620,
       8410
      ]
     },
     {
      "l": 700,
      "h": 450,
      "q": [
       6395,
       7815,
       9915
      ]
     },
     {
      "l": 700,
      "h": 500,
      "q": [
       7420,
       9110,
       11810
      ]
     },
     {
      "l": 700,
      "h": 550,
      "q": [
       8130,
       10110,
       13100
      ]
     },
     {
      "l": 700,
      "h": 600,
      "q": [
       9000,
       11380,
       14400
      ]
     },
     {
      "l": 700,
      "h": 650,
      "q": [
       9820,
       12460,
       15710
      ]
     },
     {
      "l": 700,
      "h": 700,
      "q": [
       10660,
       13530,
       16660
      ]
     },
     {
      "l": 750,
      "h": 375,
      "q": [
       5370,
       7150,
       8325
      ]
     },
     {
      "l": 750,
      "h": 400,
      "q": [
       5860,
       7150,
       9055
      ]
     },
     {
      "l": 750,
      "h": 450,
      "q": [
       6820,
       8490,
       10730
      ]
     },
     {
      "l": 750,
      "h": 500,
      "q": [
       8000,
       9880,
       12840
      ]
     },
     {
      "l": 750,
      "h": 550,
      "q": [
       9071,
       11180,
       14240
      ]
     },
     {
      "l": 750,
      "h": 600,
      "q": [
       9800,
       12370,
       15580
      ]
     },
     {
      "l": 750,
      "h": 650,
      "q": [
       10790,
       13460,
       16890
      ]
     },
     {
      "l": 750,
      "h": 700,
      "q": [
       11590,
       14680,
       18390
      ]
     },
     {
      "l": 750,
      "h": 750,
      "q": [
       12540,
       15750,
       19550
      ]
     },
     {
      "l": 800,
      "h": 400,
      "q": [
       6360,
       7780,
       10000
      ]
     },
     {
      "l": 800,
      "h": 450,
      "q": [
       7470,
       9150,
       11870
      ]
     },
     {
      "l": 800,
      "h": 500,
      "q": [
       8685,
       10975,
       13880
      ]
     },
     {
      "l": 800,
      "h": 550,
      "q": [
       9500,
       12130,
       15270
      ]
     },
     {
      "l": 800,
      "h": 600,
      "q": [
       10620,
       13350,
       16780
      ]
     },
     {
      "l": 800,
      "h": 650,
      "q": [
       11710,
       14490,
       18145
      ]
     },
     {
      "l": 800,
      "h": 700,
      "q": [
       12590,
       15830,
       19600
      ]
     },
     {
      "l": 800,
      "h": 750,
      "q": [
       13390,
       17230,
       21280
      ]
     },
     {
      "l": 800,
      "h": 800,
      "q": [
       16450,
       21540,
       26810
      ]
     }
    ],
    "douteux": [
     "75x150",
     "350x700",
     "375x750",
     "800x800"
    ],
    "source": "tableaux de sections de l'ancien standard du bureau d'études (débit admis par section en m³/h, colonnes ISO 30, ISO 40 et industriel ; ISO désigne les courbes NR) : règle interne, non normative"
   },
   "COMPOSANTS": {
    "source": "FD CEN/TR 16798-4 (octobre 2017), tableau 11",
    "reseau_soufflage": {
     "nom": "Réseau de conduits d'air fourni",
     "pa": {
      "faible": 200,
      "normale": 300,
      "importante": 600
     }
    },
    "reseau_rejet": {
     "nom": "Réseau de conduits d'air rejeté",
     "pa": {
      "faible": 100,
      "normale": 200,
      "importante": 300
     }
    },
    "batterie_chaude": {
     "nom": "Batterie de chauffage",
     "pa": {
      "faible": 40,
      "normale": 80,
      "importante": 100
     }
    },
    "batterie_froide": {
     "nom": "Batterie de refroidissement",
     "pa": {
      "faible": 100,
      "normale": 140,
      "importante": 200
     }
    },
    "recuperateur_h3": {
     "nom": "Récupérateur de chaleur H3",
     "pa": {
      "faible": 100,
      "normale": 150,
      "importante": 250
     }
    },
    "recuperateur_h2": {
     "nom": "Récupérateur de chaleur H2 à H1",
     "pa": {
      "faible": 150,
      "normale": 200,
      "importante": 300
     }
    },
    "humidificateur": {
     "nom": "Humidificateur",
     "pa": {
      "faible": 50,
      "normale": 100,
      "importante": 150
     }
    },
    "laveur": {
     "nom": "Laveur d'air",
     "pa": {
      "faible": 100,
      "normale": 200,
      "importante": 300
     }
    },
    "filtre_f7": {
     "nom": "Filtre F5 à F7",
     "pa": {
      "faible": 100,
      "normale": 150,
      "importante": 250
     }
    },
    "filtre_f9": {
     "nom": "Filtre F8 à F9",
     "pa": {
      "faible": 150,
      "normale": 250,
      "importante": 400
     }
    },
    "filtre_hepa": {
     "nom": "Filtre HEPA",
     "pa": {
      "faible": 400,
      "normale": 500,
      "importante": 700
     }
    },
    "filtre_gaz": {
     "nom": "Filtre à gaz",
     "pa": {
      "faible": 100,
      "normale": 150,
      "importante": 250
     }
    },
    "silencieux": {
     "nom": "Silencieux",
     "pa": {
      "faible": 30,
      "normale": 50,
      "importante": 80
     }
    },
    "bouche": {
     "nom": "Bouche d'air",
     "pa": {
      "faible": 30,
      "normale": 50,
      "importante": 100
     }
    },
    "entree_sortie": {
     "nom": "Entrée ou sortie d'air (prise d'air neuf, rejet)",
     "pa": {
      "faible": 20,
      "normale": 50,
      "importante": 70
     }
    }
   },
   "ETANCHEITE": {
    "classes": {
     "A": {
      "K": 0.027,
      "atc": "ATC 5",
      "circulaire": {
       "positive": 500,
       "negative": 500
      },
      "rectangulaire": {
       "positive": {
        "classe_pression_1": 400.0,
        "classe_pression_2": null,
        "classe_pression_3": null
       },
       "negative": 200
      }
     },
     "B": {
      "K": 0.009,
      "atc": "ATC 4",
      "circulaire": {
       "positive": 1000,
       "negative": 750
      },
      "rectangulaire": {
       "positive": {
        "classe_pression_1": 400.0,
        "classe_pression_2": 1000.0,
        "classe_pression_3": 2000.0
       },
       "negative": 500
      }
     },
     "C": {
      "K": 0.003,
      "atc": "ATC 3",
      "circulaire": {
       "positive": 2000,
       "negative": 750
      },
      "rectangulaire": {
       "positive": {
        "classe_pression_1": 400.0,
        "classe_pression_2": 1000.0,
        "classe_pression_3": 2000.0
       },
       "negative": 750
      }
     },
     "D": {
      "K": 0.001,
      "atc": "ATC 2",
      "circulaire": {
       "positive": 2000,
       "negative": 750
      },
      "rectangulaire": {
       "positive": {
        "classe_pression_1": 400.0,
        "classe_pression_2": 1000.0,
        "classe_pression_3": 2000.0
       },
       "negative": 750
      }
     }
    },
    "exposant": 0.65,
    "unite": "l/(s.m²)",
    "source": "NF EN 12237 (juin 2003), tableau 2 ; NF EN 1507 (juillet 2006), tableau 1 ; NF EN 16798-3 (avril 2025), tableau 23 (classes ATC)",
    "surface": "surface de gaine = longueur x périmètre nominal (NF EN 12599, octobre 2026, annexe D)"
   },
   "SFP": {
    "classes": [
     {
      "classe": "SFP 0",
      "max": 300,
      "maxInclus": false
     },
     {
      "classe": "SFP 1",
      "max": 500,
      "maxInclus": true
     },
     {
      "classe": "SFP 2",
      "max": 750,
      "maxInclus": true
     },
     {
      "classe": "SFP 3",
      "max": 1250,
      "maxInclus": true
     },
     {
      "classe": "SFP 4",
      "max": 2000,
      "maxInclus": true
     },
     {
      "classe": "SFP 5",
      "max": 3000,
      "maxInclus": true
     },
     {
      "classe": "SFP 6",
      "max": 4500,
      "maxInclus": true
     },
     {
      "classe": "SFP 7",
      "max": null,
      "maxInclus": false
     }
    ],
    "source": "NF EN 16798-3 (avril 2025), § 9.5, formules (1) et (2), tableau 16"
   },
   "DEBITS_DONNEES": {
    "logement": {
     "lignes": [
      {
       "pieces": "1",
       "cuisine": 75,
       "salle_de_bains": 15,
       "autre_salle_eau": 15,
       "wc_unique": 15,
       "wc_multiple": 15
      },
      {
       "pieces": "2",
       "cuisine": 90,
       "salle_de_bains": 15,
       "autre_salle_eau": 15,
       "wc_unique": 15,
       "wc_multiple": 15
      },
      {
       "pieces": "3",
       "cuisine": 105,
       "salle_de_bains": 30,
       "autre_salle_eau": 15,
       "wc_unique": 15,
       "wc_multiple": 15
      },
      {
       "pieces": "4",
       "cuisine": 120,
       "salle_de_bains": 30,
       "autre_salle_eau": 15,
       "wc_unique": 30,
       "wc_multiple": 15
      },
      {
       "pieces": "5 et plus",
       "cuisine": 135,
       "salle_de_bains": 30,
       "autre_salle_eau": 15,
       "wc_unique": 30,
       "wc_multiple": 15
      }
     ],
     "total_minimal": [
      35,
      60,
      75,
      90,
      105,
      120,
      135
     ],
     "cuisine_reduit": [
      20,
      30,
      45,
      45,
      45,
      45,
      45
     ],
     "source": "arrêté du 24 mars 1982 modifié relatif à l'aération des logements, art. 3 (débits extraits par pièce de service) et art. 4 (débits minimaux)"
    },
    "travail": {
     "liste": [
      {
       "id": "bureaux",
       "locaux": "bureaux, locaux sans travail physique",
       "debit": 25
      },
      {
       "id": "reunion",
       "locaux": "locaux de restauration, de vente, de réunion",
       "debit": 30
      },
      {
       "id": "atelier_leger",
       "locaux": "ateliers et locaux avec travail physique léger",
       "debit": 45
      },
      {
       "id": "atelier",
       "locaux": "autres ateliers et locaux",
       "debit": 60
      }
     ],
     "source": "Code du travail, art. R. 4222-6 (locaux à pollution non spécifique ventilés mécaniquement, débit minimal d'air neuf par occupant), lu sur Légifrance le 2026-11-29"
    }
   }
  };

  /* Aide au débit réglementaire d'une bouche : logement (arrêté du 24 mars 1982, art. 3) ou local de
     travail (Code du travail, art. R. 4222-6). Le règlement sanitaire départemental (art. 64) n'est
     pas proposé : son texte n'est pas dans la bibliothèque, ses valeurs restent à vérifier. */
  const DD = D.DEBITS_DONNEES;
  const PIECES = { cuisine: "Cuisine", salle_de_bains: "Salle de bains ou de douches", autre_salle_eau: "Autre salle d'eau", wc_unique: "WC unique", wc_multiple: "WC, logement à plusieurs WC" };
  function ligneLogement(n) { const k = Math.max(1, Math.round(Number(n) || 1)); return DD.logement.lignes[Math.min(k, 5) - 1]; }
  D.DEBITS = {
    schema: { type: "object", required: ["mode"], properties: {
      mode: { type: "string", enum: ["logement", "travail"], description: "logement : arrêté du 24 mars 1982 ; travail : Code du travail art. R. 4222-6." },
      pieces: { type: "integer", minimum: 1, description: "Logement : nombre de pièces principales." },
      piece: { type: "string", enum: Object.keys(PIECES), description: "Logement : pièce de service desservie par la bouche." },
      categorie: { type: "string", enum: DD.travail.liste.map(x => x.id), description: "Travail : " + DD.travail.liste.map(x => x.id + " (" + x.locaux + ", " + x.debit + " m3/h par occupant)").join(" ; ") },
      occupants: { type: "number", minimum: 0, description: "Travail : nombre d'occupants du local." } } },
    calculer(o) {
      if (o.mode === "travail") {
        const c = DD.travail.liste.find(x => x.id === o.categorie);
        if (!c) return { ok: false, texte: "Choisir la catégorie du local." };
        const n = Number(o.occupants) || 0;
        if (!(n > 0)) return { ok: false, texte: "Saisir le nombre d'occupants." };
        return { ok: true, q: c.debit * n, texte: `${c.debit} m³/h par occupant (${c.locaux}) x ${n} occupant${n > 1 ? "s" : ""}, Code du travail art. R. 4222-6.`, source: DD.travail.source };
      }
      const l = ligneLogement(o.pieces), p = o.piece || "cuisine";
      if (!PIECES[p]) return { ok: false, texte: "Choisir la pièce de service." };
      const k = Math.max(1, Math.round(Number(o.pieces) || 1));
      return { ok: true, q: l[p], texte: `${PIECES[p]}, logement de ${k} pièce${k > 1 ? "s" : ""} principale${k > 1 ? "s" : ""} : débit extrait de l'arrêté du 24 mars 1982, art. 3${p === "cuisine" ? " (débit de pointe ; débit réduit minimal " + DD.logement.cuisine_reduit[Math.min(k, 7) - 1] + " m³/h, art. 4)" : ""}.`, source: DD.logement.source };
    },
    formulaire(usage) {
      const opt = (v, l, s) => `<option value="${v}"${s ? " selected" : ""}>${l}</option>`;
      const hab = usage === "habitation";
      return `<div class="grid2">
        <div class="fld pleine"><label for="dbMode">Local</label><select id="dbMode" data-f="mode">${opt("logement", "Pièce de service d'un logement (arrêté du 24 mars 1982)", hab)}${opt("travail", "Local de travail (Code du travail, art. R. 4222-6)", !hab)}</select></div>
        <div class="fld"><label for="dbPieces">Pièces principales du logement</label><input id="dbPieces" data-f="pieces" type="number" min="1" step="1" value="3"></div>
        <div class="fld"><label for="dbPiece">Pièce de service</label><select id="dbPiece" data-f="piece">${Object.entries(PIECES).map(([k, l]) => opt(k, l, k === "cuisine")).join("")}</select></div>
        <div class="fld"><label for="dbCat">Catégorie du local de travail</label><select id="dbCat" data-f="categorie">${DD.travail.liste.map(x => opt(x.id, x.locaux + " (" + x.debit + " m³/h par occupant)", x.id === "bureaux")).join("")}</select></div>
        <div class="fld"><label for="dbOcc">Occupants</label><input id="dbOcc" data-f="occupants" type="number" min="0" step="1" value="1"></div>
      </div>
      <p id="debitRes" class="debit-res"></p>
      <p class="hint">Le règlement sanitaire départemental (art. 64) n'est pas proposé : son texte n'a pas pu être vérifié pour cet outil. Les débits d'un logement par pièce de service sont ceux de l'art. 3 de l'arrêté de 1982, que chaque pièce doit pouvoir atteindre.</p>
      <button type="button" class="btn" id="debitOk" data-ico="succes">Reporter ce débit</button>`;
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = D;
  else racine.DONNEES_GV = D;
})(typeof window !== "undefined" ? window : this);
