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

  /* Aide au débit réglementaire d'une bouche : pièce de service d'un logement (arrêté du 24 mars 1982,
     art. 3 et 4), local de travail (Code du travail, art. R. 4222-6), locaux recevant des personnes
     sans activité salariée (RSD type, art. 64.1) et locaux à pollution spécifique (RSD type, art. 64.2).
     Le RSD repris est le règlement type de la circulaire du 9 août 1978 modifiée, relu dans ses
     tableaux le 2026-11-29 : le RSD applicable est celui du département, qui peut différer. */
  const DD = D.DEBITS_DONNEES;
  DD.rsd = {
    source: "RSD type : circulaire du 9 août 1978 modifiée relative à la révision du règlement sanitaire départemental type (modifications de la circulaire du 20 janvier 1983 comprises), art. 64",
    // art. 64.1, tableau : débit minimal d'air neuf par occupant (air à 1,2 kg/m3), locaux avec / sans interdiction de fumer ;
    // null : le texte imprime un signe " dans la colonne sans interdiction de fumer
    non_specifique: [
      { id: "ens_premier", locaux: "Enseignement : classes, salles d'études, laboratoires des maternelles, primaires et secondaires du 1er cycle", interdit: 15, autorise: null },
      { id: "ens_second", locaux: "Enseignement : classes, salles d'études, laboratoires des secondaires du 2e cycle et universitaires", interdit: 18, autorise: 25 },
      { id: "ens_ateliers", locaux: "Enseignement : ateliers", interdit: 18, autorise: 25 },
      { id: "heb_collectif", locaux: "Hébergement : chambres collectives (plus de trois personnes), dortoirs, cellules, salles de repos", interdit: 18, autorise: 25 },
      { id: "heb_chambre", locaux: "Hébergement : chambre de moins de trois personnes", parLocal: 30, note: "note 1 du tableau" },
      { id: "bureaux", locaux: "Bureaux et assimilés : accueil, bibliothèques, bureaux de poste, banques", interdit: 18, autorise: 25 },
      { id: "reunion", locaux: "Réunion : salles de réunion, de spectacle, de culte, clubs, foyers", interdit: 18, autorise: 30 },
      { id: "vente", locaux: "Vente : boutiques, supermarchés", interdit: 22, autorise: 30 },
      { id: "restauration", locaux: "Restauration : cafés, bars, restaurants, cantines, salles à manger", interdit: 22, autorise: 30 },
      { id: "sport_piscine", locaux: "Sport : par sportif, dans une piscine", interdit: 22, autorise: null },
      { id: "sport_autre", locaux: "Sport : par sportif, dans les autres locaux", interdit: 25, autorise: 30 },
      { id: "sport_spectateur", locaux: "Sport : par spectateur", interdit: 18, autorise: 30 },
      { id: "episodique", locaux: "Présence épisodique (dépôts, archives, circulations, halls) sans ventilation par les locaux adjacents", parM2: 0.36, note: "0,1 l/s par m², alinéa qui suit le tableau" }
    ],
    // art. 64.2, tableau : débit minimal d'air neuf en m3/h ; N = nombre d'équipements du local
    specifique: [
      { id: "ind_sdb", locaux: "Usage individuel : salle de bains ou de douches", base: 15 },
      { id: "ind_sdb_wc", locaux: "Usage individuel : salle de bains ou de douches commune avec WC", base: 15 },
      { id: "ind_wc", locaux: "Usage individuel : WC", base: 15 },
      { id: "col_wc", locaux: "Usage collectif : WC isolé", base: 30 },
      { id: "col_sdb", locaux: "Usage collectif : salle de bains ou douches isolée", base: 45 },
      { id: "col_sdb_wc", locaux: "Usage collectif : salle de bains ou douches commune avec WC", base: 60 },
      { id: "col_groupes", locaux: "Usage collectif : bains, douches et WC groupés", base: 30, parN: 15 },
      { id: "col_lavabos", locaux: "Usage collectif : lavabos groupés", base: 10, parN: 5 },
      { id: "linge", locaux: "Salle de lavage, séchage et repassage du linge", parM2: 5 },
      { id: "office", locaux: "Cuisine collective : office relais", parRepas: 15 },
      { id: "cuisine", locaux: "Cuisine collective (débit selon le nombre de repas servis simultanément)", tranches: [
        { max: 150, parRepas: 25 }, { max: 500, parRepas: 20, min: 3750 }, { max: 1500, parRepas: 15, min: 10000 }, { max: null, parRepas: 10, min: 22500 }] }
    ]
  };
  const PIECES = { cuisine: "Cuisine", salle_de_bains: "Salle de bains ou de douches", autre_salle_eau: "Autre salle d'eau", wc_unique: "WC unique", wc_multiple: "WC, logement à plusieurs WC" };
  const MODES = {
    logement: "Pièce de service d'un logement (arrêté du 24 mars 1982)",
    travail: "Local de travail, personnel (Code du travail, art. R. 4222-6)",
    rsd_64_1: "Local recevant du public ou des occupants non salariés (RSD type, art. 64.1)",
    rsd_64_2: "Sanitaires, linge ou cuisine collective (RSD type, art. 64.2)"
  };
  const RSD1 = DD.rsd.non_specifique, RSD2 = DD.rsd.specifique;
  function ligneLogement(n) { const k = Math.max(1, Math.round(Number(n) || 1)); return DD.logement.lignes[Math.min(k, 5) - 1]; }
  const nb = (x, d) => Number(x).toLocaleString("fr-FR", { maximumFractionDigits: d == null ? 2 : d });
  const sansCaptage = o => o.captage === false || o.captage === "non";
  const src64 = al => `RSD type, art. ${al} (circulaire du 9 août 1978 modifiée) ; à vérifier dans le RSD du département`;
  const FIN_642 = " Valable pour une ventilation indépendante de la pièce ; ventilée par une pièce principale ou une circulation, retenir le plus grand des débits des art. 64.1 et 64.2.";

  function calculerRsd1(o) {
    const l = RSD1.find(x => x.id === o.local_rsd);
    if (!l) return { ok: false, texte: "Choisir le type de local." };
    if (l.parLocal) return { ok: true, q: l.parLocal, texte: `${l.locaux} : ${l.parLocal} m³/h par local (${l.note}), ${src64("64.1")}.`, source: DD.rsd.source };
    if (l.parM2) {
      const sfc = Number(o.surface) || 0;
      if (!(sfc > 0)) return { ok: false, texte: "Saisir la surface du local." };
      return { ok: true, q: Math.round(l.parM2 * sfc * 10) / 10, texte: `${l.locaux} : 0,1 l/s par m², soit 0,36 m³/h x ${nb(sfc)} m², ${src64("64.1")}.`, source: DD.rsd.source };
    }
    const n = Number(o.occupants) || 0;
    if (!(n > 0)) return { ok: false, texte: "Saisir le nombre d'occupants." };
    const autorise = o.fumer === "autorise", sansValeur = autorise && l.autorise == null;
    const parOcc = autorise && !sansValeur ? l.autorise : l.interdit;
    return { ok: true, q: parOcc * n, source: DD.rsd.source,
      texte: `${parOcc} m³/h par occupant (${l.locaux}, ${autorise ? "local sans interdiction de fumer" : "local avec interdiction de fumer"}) x ${n} occupant${n > 1 ? "s" : ""}, ${src64("64.1")}.` +
        (sansValeur ? " Le texte ne donne pas de valeur distincte sans interdiction de fumer (signe \") : valeur de la première colonne retenue." : "") };
  }
  function calculerRsd2(o) {
    const p = RSD2.find(x => x.id === o.piece_rsd);
    if (!p) return { ok: false, texte: "Choisir la pièce." };
    if (p.parN) {
      const N = Math.max(0, Math.round(Number(o.equipements) || 0));
      if (!(N > 0)) return { ok: false, texte: "Saisir le nombre d'équipements du local." };
      return { ok: true, q: p.base + p.parN * N, texte: `${p.locaux} : ${p.base} + ${p.parN} N avec N = ${N}, ${src64("64.2")}.` + FIN_642, source: DD.rsd.source };
    }
    if (p.parM2) {
      const sfc = Number(o.surface) || 0;
      if (!(sfc > 0)) return { ok: false, texte: "Saisir la surface du local." };
      const brut = p.parM2 * sfc, q = Math.ceil(brut / 15 - 1e-9) * 15;
      return { ok: true, q, texte: `${p.locaux} : 5 m³/h par m² x ${nb(sfc)} m² = ${nb(brut, 1)} m³/h, arrondi au multiple de 15 supérieur comme le recommande la note 1, ${src64("64.2")}.` + FIN_642, source: DD.rsd.source };
    }
    if (p.parRepas || p.tranches) {
      const R = Math.max(0, Math.round(Number(o.repas) || 0));
      if (!(R > 0)) return { ok: false, texte: "Saisir le nombre de repas servis simultanément." };
      let par = p.parRepas, mini = 0, detail = "";
      if (p.tranches) {
        const t = p.tranches.find(x => x.max == null || R <= x.max);
        par = t.parRepas; mini = t.min || 0;
        detail = t.max == null ? " (plus de 1 500 repas ; minimum de 22 500 m³/h de la note 4, rattaché à cette ligne par déduction, la note n'y étant pas appelée)" : mini ? ` (au moins ${nb(mini, 0)} m³/h)` : "";
      }
      let q = Math.max(par * R, mini);
      const double = sansCaptage(o);
      if (double) q *= 2;
      return { ok: true, q, source: DD.rsd.source,
        texte: `${p.locaux.replace(/ \(.*\)$/, "")} : ${par} m³/h par repas x ${R} repas${detail}${double ? ", doublé faute de captage des polluants à l'émission" : ""}, ${src64("64.2")}.` + FIN_642 };
    }
    return { ok: true, q: p.base, texte: `${p.locaux} : ${p.base} m³/h, ${src64("64.2")}.` + FIN_642, source: DD.rsd.source };
  }

  D.DEBITS = {
    schema: { type: "object", required: ["mode"], properties: {
      mode: { type: "string", enum: Object.keys(MODES), description: Object.entries(MODES).map(([k, v]) => k + " : " + v).join(" ; ") + ". Le RSD type vise les personnes sans activité salariée ; le personnel relève du Code du travail." },
      pieces: { type: "integer", minimum: 1, description: "logement : nombre de pièces principales." },
      piece: { type: "string", enum: Object.keys(PIECES), description: "logement : pièce de service desservie par la bouche." },
      categorie: { type: "string", enum: DD.travail.liste.map(x => x.id), description: "travail : " + DD.travail.liste.map(x => x.id + " (" + x.locaux + ", " + x.debit + " m3/h par occupant)").join(" ; ") },
      local_rsd: { type: "string", enum: RSD1.map(x => x.id), description: "rsd_64_1 : " + RSD1.map(x => x.id + " (" + x.locaux + ")").join(" ; ") },
      fumer: { type: "string", enum: ["interdit", "autorise"], default: "interdit", description: "rsd_64_1 : colonne du tableau, local avec ou sans interdiction de fumer (choix de l'ingénieur)." },
      occupants: { type: "number", minimum: 0, description: "travail et rsd_64_1 : nombre d'occupants (RSD : toutes les personnes qui fréquentent le local)." },
      piece_rsd: { type: "string", enum: RSD2.map(x => x.id), description: "rsd_64_2 : " + RSD2.map(x => x.id + " (" + x.locaux + ")").join(" ; ") },
      equipements: { type: "integer", minimum: 0, description: "rsd_64_2, groupes sanitaires et lavabos : nombre N d'équipements du local." },
      surface: { type: "number", minimum: 0, description: "Surface du local en m2 (présence épisodique, salle de linge)." },
      repas: { type: "integer", minimum: 0, description: "rsd_64_2, cuisines collectives : nombre de repas servis simultanément." },
      captage: { type: "boolean", default: true, description: "rsd_64_2, cuisines : false si les polluants ne peuvent pas être captés au voisinage de leur émission (débits doublés)." } } },
    // champs utiles selon le choix en cours (la page n'affiche que ceux-là)
    champs(o) {
      const m = (o && o.mode) || "logement";
      if (m === "logement") return ["mode", "pieces", "piece"];
      if (m === "travail") return ["mode", "categorie", "occupants"];
      if (m === "rsd_64_1") {
        const l = RSD1.find(x => x.id === o.local_rsd) || RSD1[0];
        return ["mode", "local_rsd", ...(l.parLocal ? [] : l.parM2 ? ["surface"] : ["fumer", "occupants"])];
      }
      const p = RSD2.find(x => x.id === o.piece_rsd) || RSD2[0];
      return ["mode", "piece_rsd", ...(p.parN ? ["equipements"] : []), ...(p.parM2 ? ["surface"] : []), ...(p.parRepas || p.tranches ? ["repas", "captage"] : [])];
    },
    calculer(o) {
      o = o || {};
      if (o.mode === "rsd_64_1") return calculerRsd1(o);
      if (o.mode === "rsd_64_2") return calculerRsd2(o);
      if (o.mode === "travail") {
        const c = DD.travail.liste.find(x => x.id === o.categorie);
        if (!c) return { ok: false, texte: "Choisir la catégorie du local." };
        const n = Number(o.occupants) || 0;
        if (!(n > 0)) return { ok: false, texte: "Saisir le nombre d'occupants." };
        return { ok: true, q: c.debit * n, texte: `${c.debit} m³/h par occupant (${c.locaux}) x ${n} occupant${n > 1 ? "s" : ""}, Code du travail art. R. 4222-6.`, source: DD.travail.source };
      }
      const l = ligneLogement(o.pieces), pc = o.piece || "cuisine";
      if (!PIECES[pc]) return { ok: false, texte: "Choisir la pièce de service." };
      const k = Math.max(1, Math.round(Number(o.pieces) || 1));
      return { ok: true, q: l[pc], texte: `${PIECES[pc]}, logement de ${k} pièce${k > 1 ? "s" : ""} principale${k > 1 ? "s" : ""} : débit extrait de l'arrêté du 24 mars 1982, art. 3${pc === "cuisine" ? " (débit de pointe ; débit réduit minimal " + DD.logement.cuisine_reduit[Math.min(k, 7) - 1] + " m³/h, art. 4)" : ""}.`, source: DD.logement.source };
    },
    formulaire(usage) {
      const opt = (v, l, s) => `<option value="${v}"${s ? " selected" : ""}>${l}</option>`;
      const hab = usage === "habitation";
      return `<div class="grid2">
        <div class="fld pleine"><label for="dbMode">Local</label><select id="dbMode" data-f="mode">${Object.entries(MODES).map(([k, l]) => opt(k, l, hab ? k === "logement" : k === "travail")).join("")}</select></div>
        <div class="fld"><label for="dbPieces">Pièces principales du logement</label><input id="dbPieces" data-f="pieces" type="number" min="1" step="1" value="3"></div>
        <div class="fld"><label for="dbPiece">Pièce de service</label><select id="dbPiece" data-f="piece">${Object.entries(PIECES).map(([k, l]) => opt(k, l, k === "cuisine")).join("")}</select></div>
        <div class="fld"><label for="dbCat">Catégorie du local de travail</label><select id="dbCat" data-f="categorie">${DD.travail.liste.map(x => opt(x.id, x.locaux + " (" + x.debit + " m³/h par occupant)", x.id === "bureaux")).join("")}</select></div>
        <div class="fld pleine"><label for="dbRsd1">Type de local</label><select id="dbRsd1" data-f="local_rsd">${RSD1.map(x => opt(x.id, x.locaux, x.id === "bureaux")).join("")}</select></div>
        <div class="fld"><label for="dbFumer">Tabac</label><select id="dbFumer" data-f="fumer">${opt("interdit", "Local avec interdiction de fumer", true)}${opt("autorise", "Local sans interdiction de fumer")}</select></div>
        <div class="fld pleine"><label for="dbRsd2">Pièce</label><select id="dbRsd2" data-f="piece_rsd">${RSD2.map(x => opt(x.id, x.locaux, x.id === "col_wc")).join("")}</select></div>
        <div class="fld"><label for="dbOcc">Occupants</label><input id="dbOcc" data-f="occupants" type="number" min="0" step="1" value="1"></div>
        <div class="fld"><label for="dbN">Équipements du local (N)</label><input id="dbN" data-f="equipements" type="number" min="0" step="1" value="2"></div>
        <div class="fld"><label for="dbSurf">Surface du local (m²)</label><input id="dbSurf" data-f="surface" type="number" min="0" step="0.5" value="10"></div>
        <div class="fld"><label for="dbRepas">Repas servis simultanément</label><input id="dbRepas" data-f="repas" type="number" min="0" step="1" value="100"></div>
        <div class="fld"><label for="dbCapt">Captage des polluants à l'émission</label><select id="dbCapt" data-f="captage">${opt("oui", "Possible", true)}${opt("non", "Impossible (débits doublés)")}</select></div>
      </div>
      <p id="debitRes" class="debit-res"></p>
      <p class="hint">Le RSD repris est le règlement type (circulaire du 9 août 1978 modifiée) : le RSD applicable est celui du département, à vérifier. Ses débits visent les personnes sans activité salariée ; le personnel relève du Code du travail. La colonne avec ou sans interdiction de fumer est un choix de l'ingénieur. Les débits d'un logement par pièce de service sont ceux de l'art. 3 de l'arrêté de 1982, que chaque pièce doit pouvoir atteindre.</p>
      <button type="button" class="btn" id="debitOk" data-ico="succes">Reporter ce débit</button>`;
    }
  };
  /* VMC collective autoréglable : NF DTU 68.3 P1-1-2 (juin 2013), relu le 2026-11-30 ; foisonnement :
     NF DTU 68.3 P1-1-1 (juin 2013), § 5.1.8. */
  D.VMC = {
    source: "NF DTU 68.3 P1-1-2 (juin 2013), ventilation mécanique contrôlée autoréglable simple flux",
    // § 5.1.1, tableau 1 : diamètre (mm) et débit (m3/h) donnant moins de 1 Pa/m, par partie du réseau
    tableau1: {
      terminal: [[80, 45], [125, 135], [160, 200]],
      colonne: [[80, 45], [125, 135], [160, 200], [200, 450], [250, 800], [315, 1400], [355, 1800], [400, 2300]],
      principal: [[200, 450], [250, 800], [315, 1400], [355, 1950], [400, 2300], [450, 3080], [500, 4100], [560, 5300], [630, 6750]]
    },
    vitesses: { terminal: 4, colonne: 5, principal: 6 },   // tableau 1, vitesse maximale (m/s)
    perteMax: 1,                                           // § 5.1.1 : 1 Pa/m au plus
    // NF DTU 68.3 P1-1-1 § 5.1.8 : coefficient k selon le nombre N de dispositifs temporisés (20 à 30 min) d'une colonne
    foisonnement: [{ nMax: 3, k: 1 }, { nMax: 4, k: 0.8 }, { nMax: 5, k: 0.6 }, { nMax: null, k: 0.5 }],
    fuites: { neuf: 0.12, joints: 0.05 },                  // § 5.1.5.1, part du débit foisonné de chaque bouche
    entreesAir: 20,                                        // Pa, § 5.1.6.1 a et § B.3.3
    tirage: { H1: 1, H2: 0.85, H3: 0.75 },                 // Pa par mètre de dénivellation, § 5.1.9.2
    plageExemple: [50, 160]                                // Pa, exemple du § B.3.6 ; valeurs du fabricant à saisir
  };
  if (typeof module !== "undefined" && module.exports) module.exports = D;
  else racine.DONNEES_GV = D;
})(typeof window !== "undefined" ? window : this);
