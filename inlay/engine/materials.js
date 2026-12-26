const MAT={
 crema:{n:'Crema Marfil',c:'#eee4d1',v:'#c9b28c',o:.45,f:.07},
 sodalite:{n:'Sodalite blue',c:'#3b5ca6',v:'#c9d6f2',o:.35,f:.5,sp:1},
 rosso:{n:'Rosso Levanto',c:'#7b2d26',v:'#d3a38f',o:.5,f:.08},
 bardiglio:{n:'Bardiglio',c:'#aeb5bd',v:'#eef1f4',o:.5,f:.07},
 onyx:{n:'Honey onyx',c:'#c98a45',v:'#f3cf98',o:.55,f:.09},
 giallo:{n:'Giallo Siena',c:'#e2ad3d',v:'#f6dd97',o:.45,f:.08},
 verde:{n:'Verde Guatemala',c:'#2f5a43',v:'#9cc7ab',o:.45,f:.08},
 sage:{n:'Green onyx',c:'#9fbb7e',v:'#e3f0cf',o:.45,f:.09},
 thassos:{n:'Thassos white',c:'#fafaf7',v:'#cfd2d4',o:.35,f:.08},
 emperador:{n:'Emperador dark',c:'#5a3d2c',v:'#c7a585',o:.45,f:.08},
 macaubas:{n:'Azul Macaubas',c:'#7fa8c8',v:'#e4eef5',o:.45,f:.06},
 rosa:{n:'Rosa Portogallo',c:'#d99d86',v:'#f3d3c4',o:.45,f:.08},
 terracotta:{n:'Rosso Verona',c:'#a8553a',v:'#d79574',o:.4,f:.08},
 travertine:{n:'Noce travertine',c:'#c8a77e',v:'#e6d2b3',o:.4,f:.12}};

Object.assign(MAT,{
 carrara:{n:'Carrara marble',c:'#e4e4e0',v:'#868d95',o:.55,f:.07},
 nero:{n:'Nero Marquina',c:'#1e1e20',v:'#e6e6e6',o:.5,f:.06},
 calacatta:{n:'Calacatta gold',c:'#f4f0e7',v:'#a5895a',o:.55,f:.05},
 ocean:{n:'Ocean blue quartzite',c:'#2d6f80',v:'#9fd0dc',o:.4,f:.07},
 coral:{n:'Coral onyx',c:'#d9714e',v:'#f5b89d',o:.45,f:.09},
 blush:{n:'Pink onyx',c:'#ecc3b6',v:'#fbe6df',o:.45,f:.09},
 jade:{n:'Jade onyx',c:'#b9d4b0',v:'#e9f3e4',o:.45,f:.09},
 lemon:{n:'Yellow onyx',c:'#ecd667',v:'#fbf0b9',o:.45,f:.09},
 charcoal:{n:'Charcoal porcelain',c:'#45474a',v:'#85888b',o:.3,f:.9,sp:1}});
// Marbles for flowing botanical work, in quiet families of one color, from calm to strongly veined. `look` is how strong the veins are, how cloudy the stone is
// (both in percent) and how far apart the veins lie (mm). `marks` is for stone that is drawn out in streaks or was crushed and healed. `run` is for grounds, whose veins all run one way; in the others they follow each piece. Our own likenesses of kinds of stone, not of any quarry's or maker's.
Object.assign(MAT,{
 snow:{n:'White marble, calm',c:'#f2f0ec',v:'#a5a09a',o:.35,f:.05,look:[52,0,140],marks:'broken'},
 paonazzo:{n:'White marble, strongly veined',c:'#f0ede7',v:'#857b72',o:.6,f:.05,look:[88,0,110],marks:'broken'},
 ivory:{n:'Cream marble',c:'#ebe5d9',v:'#a28c70',o:.4,f:.05,look:[62,0,130],marks:'broken'},
 silver:{n:'Warm gray marble',c:'#cdc7bf',v:'#8c8276',o:.4,f:.05,look:[78,30,80],marks:'broken'},
 taupe:{n:'Taupe marble, veined',c:'#b7aea4',v:'#7d7168',o:.6,f:.05,look:[72,34,105],marks:'broken'},
 greige:{n:'Warm gray marble, strongly veined',c:'#d3cdc5',v:'#5e554e',o:.6,f:.05,look:[98,26,100],marks:'broken'},
 arabesco:{n:'White marble, bold gray veins',c:'#ece8e1',v:'#5c5148',o:.6,f:.05,look:[98,16,85]},
 dove:{n:'Light gray marble, veined',c:'#dedad3',v:'#7b7067',o:.5,f:.05,look:[90,24,92],marks:'broken'},
 bluestone:{n:'Blue-gray marble',c:'#93a0a8',v:'#5a6872',o:.5,f:.06,look:[72,55,42],marks:'broken'},
 mist:{n:'Gray-green marble',c:'#a0aaa5',v:'#717d78',o:.4,f:.06,look:[72,50,50],marks:'broken'},
 graphite:{n:'Dark gray marble',c:'#565d61',v:'#a9afb1',o:.4,f:.06,look:[60,46,60],marks:'broken'},
 petal:{n:'White marble, striped',c:'#ebe4de',v:'#a8958b',o:.5,f:.08,look:[70,0,38],marks:'streaks'},
 rosato:{n:'Blush marble, striped',c:'#e8dbd3',v:'#ad9187',o:.5,f:.08,look:[72,0,36],marks:'streaks'},
 shell:{n:'Pearl marble, striped',c:'#d5ccc6',v:'#9b8c84',o:.5,f:.08,look:[70,0,40],marks:'streaks'},
 blush:{n:'Soft pink marble, striped',c:'#d9c6bd',v:'#a5887e',o:.5,f:.08,look:[70,0,40],marks:'streaks'},
 almond:{n:'Tan marble',c:'#ceb298',v:'#a27d5f',o:.45,f:.07,look:[66,0,45],marks:'streaks'},
 dustyrose:{n:'Rose marble',c:'#c7a197',v:'#94665d',o:.45,f:.07,look:[66,0,45],marks:'streaks'}});
