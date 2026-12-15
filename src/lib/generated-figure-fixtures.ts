import type { ReadingFigure } from "@/types";

/**
 * Worksheet question stems with the diagram the figure pass drew for them
 * (inference-backend figure_pass.render_figures, its still HTML/SVG rules, the
 * small model), unedited. For the graphics gallery and its visual tests: what
 * a generated diagram looks like in the app at phone and laptop width.
 */
export const GENERATED_FIGURE_FIXTURES: { id: string; kind: string; question: string; figure: ReadingFigure }[] = [
  {
    "id": "gen-stars",
    "kind": "branching flow diagram",
    "question": "The labelled branching diagram shows two stellar life-cycle paths. Use it to answer both parts.",
    "figure": {
      "id": "fig-stars",
      "type": "html",
      "title": "Stellar life cycles",
      "html": "<svg viewBox=\"0 0 320 452\" width=\"100%\" role=\"img\" aria-label=\"A stellar life-cycle diagram branching from a main sequence star into paths A and B.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><defs><marker id=\"arrow\" markerWidth=\"8\" markerHeight=\"8\" refX=\"7\" refY=\"4\" orient=\"auto\"><path d=\"M0,0 L8,4 L0,8\" fill=\"var(--foreground)\"/></marker></defs><g fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"><rect x=\"112\" y=\"12\" width=\"96\" height=\"36\"/><rect x=\"112\" y=\"68\" width=\"96\" height=\"36\"/><rect x=\"86\" y=\"124\" width=\"148\" height=\"42\"/><rect x=\"8\" y=\"207\" width=\"136\" height=\"60\"/><rect x=\"176\" y=\"207\" width=\"136\" height=\"60\"/><rect x=\"8\" y=\"283\" width=\"136\" height=\"38\"/><rect x=\"8\" y=\"340\" width=\"136\" height=\"42\"/><rect x=\"8\" y=\"401\" width=\"136\" height=\"42\"/><rect x=\"176\" y=\"283\" width=\"136\" height=\"38\"/><rect x=\"176\" y=\"340\" width=\"136\" height=\"42\"/><rect x=\"176\" y=\"401\" width=\"136\" height=\"42\"/></g><g fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.8\" marker-end=\"url(#arrow)\"><path d=\"M160 48 V68\"/><path d=\"M160 104 V124\"/><path d=\"M160 166 V183 L76 207\"/><path d=\"M160 166 V183 L244 207\"/><path d=\"M76 267 V283\"/><path d=\"M76 321 V340\"/><path d=\"M76 382 V401\"/><path d=\"M244 267 V283\"/><path d=\"M244 321 V340\"/><path d=\"M244 382 V401\"/></g><g font-size=\"14\" text-anchor=\"middle\" fill=\"var(--foreground)\"><text x=\"160\" y=\"35\">Nebula</text><text x=\"160\" y=\"91\">Protostar</text><text x=\"160\" y=\"142\"><tspan x=\"160\">Main sequence</tspan><tspan x=\"160\" dy=\"16\">star</tspan></text><text x=\"76\" y=\"226\"><tspan x=\"76\">Path A</tspan><tspan x=\"76\" dy=\"17\">About the mass</tspan><tspan x=\"76\" dy=\"16\">of the Sun</tspan></text><text x=\"244\" y=\"226\"><tspan x=\"244\">Path B</tspan><tspan x=\"244\" dy=\"17\">Much more massive</tspan><tspan x=\"244\" dy=\"16\">than the Sun</tspan></text><text x=\"76\" y=\"307\">Red giant</text><text x=\"76\" y=\"366\">Planetary nebula</text><text x=\"76\" y=\"427\">White dwarf</text><text x=\"244\" y=\"307\">Red supergiant</text><text x=\"244\" y=\"366\">Supernova</text><text x=\"244\" y=\"418\"><tspan x=\"244\">Neutron star or</tspan><tspan x=\"244\" dy=\"16\">black hole</tspan></text></g></svg>"
    }
  },
  {
    "id": "gen-circuit",
    "kind": "circuit",
    "question": "In the circuit shown, resistors R1 and R2 are connected in series with a 12 V battery. The ammeter reads 0.50 A and the voltmeter is connected across R2.",
    "figure": {
      "id": "fig-circuit",
      "type": "html",
      "title": "Series circuit",
      "html": "<svg viewBox=\"0 0 320 230\" width=\"100%\" role=\"img\" aria-label=\"A series circuit with a 12 volt battery, ammeter, two resistors and a voltmeter across R2.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><g fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.8\"><path d=\"M52 40 H118 M146 40 H260 V82\"/><path d=\"M260 122 V166 H218 M178 166 H52 V109 M52 91 V40\"/><circle cx=\"132\" cy=\"40\" r=\"14\"/><rect x=\"242\" y=\"82\" width=\"36\" height=\"40\" fill=\"var(--muted)\"/><rect x=\"178\" y=\"150\" width=\"40\" height=\"32\" fill=\"var(--muted)\"/><path d=\"M52 40 V78 M52 108 V166\"/><path d=\"M42 78 H62 M46 108 H58\" stroke-width=\"2.5\"/><path d=\"M178 166 V202 H160 M236 202 H218 V166\"/><circle cx=\"198\" cy=\"202\" r=\"13\"/></g><g font-size=\"13\" fill=\"var(--foreground)\" text-anchor=\"middle\"><text x=\"132\" y=\"45\">A</text><text x=\"260\" y=\"105\">R1</text><text x=\"198\" y=\"170\">R2</text><text x=\"198\" y=\"207\">V</text></g><g font-size=\"13\" fill=\"var(--foreground)\"><text x=\"68\" y=\"95\">12 V</text><text x=\"286\" y=\"101\">6 Ω</text></g></svg>"
    }
  },
  {
    "id": "gen-slope",
    "kind": "forces",
    "question": "The diagram shows a block at rest on a rough slope inclined at 30° to the horizontal. Three forces act on the block, labelled W, N and F.",
    "figure": {
      "id": "fig-slope",
      "type": "html",
      "title": "Forces on a slope",
      "html": "<svg viewBox=\"0 0 320 230\" width=\"100%\" role=\"img\" aria-label=\"A block at rest on a 30 degree slope with forces W, N and F shown as arrows.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><defs><marker id=\"arrow-slope\" markerWidth=\"8\" markerHeight=\"8\" refX=\"7\" refY=\"4\" orient=\"auto\"><path d=\"M0,0 L8,4 L0,8\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/></marker></defs><g fill=\"none\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.8\"><line x1=\"38\" y1=\"190\" x2=\"282\" y2=\"190\"/><line x1=\"56\" y1=\"190\" x2=\"238\" y2=\"85\"/></g><path d=\"M88 190 A32 32 0 0 0 84 174\" fill=\"none\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\"/><g font-size=\"13\" fill=\"var(--foreground)\"><text x=\"96\" y=\"181\">30°</text></g><g transform=\"rotate(-30 166 127)\"><rect x=\"143\" y=\"102\" width=\"46\" height=\"32\" fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.8\"/></g><g fill=\"none\" stroke=\"var(--accent)\" stroke-width=\"2\" marker-end=\"url(#arrow-slope)\"><line x1=\"166\" y1=\"118\" x2=\"220\" y2=\"87\"/></g><g fill=\"none\" stroke=\"var(--sky)\" stroke-width=\"2\" marker-end=\"url(#arrow-slope)\"><line x1=\"166\" y1=\"118\" x2=\"130\" y2=\"56\"/></g><g fill=\"none\" stroke=\"var(--rose)\" stroke-width=\"2\" marker-end=\"url(#arrow-slope)\"><line x1=\"166\" y1=\"118\" x2=\"166\" y2=\"204\"/></g><g font-size=\"14\" fill=\"var(--foreground)\"><text x=\"226\" y=\"86\">F</text><text x=\"117\" y=\"51\">N</text><text x=\"173\" y=\"216\">W</text></g></svg>"
    }
  },
  {
    "id": "gen-cell",
    "kind": "labelled structure",
    "question": "The diagram shows an animal cell. Four structures are labelled A, B, C and D.",
    "figure": {
      "id": "fig-cell",
      "type": "html",
      "title": "Animal cell",
      "html": "<svg viewBox=\"0 0 320 220\" width=\"100%\" role=\"img\" aria-label=\"Animal cell diagram with nucleus, membrane, mitochondrion and cytoplasm labelled A to D.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><defs><marker id=\"arrow\" markerWidth=\"7\" markerHeight=\"7\" refX=\"5\" refY=\"3.5\" orient=\"auto\"><path d=\"M0,0 L7,3.5 L0,7\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/></marker></defs><path d=\"M58 114 C45 87 64 53 98 47 C122 28 155 43 174 36 C207 29 239 49 245 77 C269 95 262 131 245 146 C237 178 204 188 177 178 C145 195 115 179 93 184 C64 174 48 146 58 114Z\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"2\"/><ellipse cx=\"151\" cy=\"111\" rx=\"35\" ry=\"29\" fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.8\"/><ellipse cx=\"93\" cy=\"106\" rx=\"15\" ry=\"8\" transform=\"rotate(-22 93 106)\" fill=\"none\" stroke=\"var(--accent)\" stroke-width=\"2\"/><path d=\"M82 107 Q91 99 101 105 M85 111 Q94 103 103 109\" fill=\"none\" stroke=\"var(--accent)\" stroke-width=\"1.5\"/><ellipse cx=\"207\" cy=\"119\" rx=\"14\" ry=\"7\" transform=\"rotate(20 207 119)\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><path d=\"M197 118 Q207 111 217 120\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><ellipse cx=\"135\" cy=\"157\" rx=\"13\" ry=\"6\" transform=\"rotate(-15 135 157)\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><circle cx=\"111\" cy=\"78\" r=\"2.4\" fill=\"var(--foreground)\"/><circle cx=\"124\" cy=\"69\" r=\"2.4\" fill=\"var(--foreground)\"/><circle cx=\"184\" cy=\"81\" r=\"2.4\" fill=\"var(--foreground)\"/><circle cx=\"177\" cy=\"151\" r=\"2.4\" fill=\"var(--foreground)\"/><circle cx=\"223\" cy=\"99\" r=\"2.4\" fill=\"var(--foreground)\"/><path d=\"M151 82 L151 51 L128 51\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"117\" y=\"56\" font-size=\"14\" fill=\"var(--foreground)\" text-anchor=\"end\">A</text><path d=\"M245 79 L275 57 L287 57\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"295\" y=\"62\" font-size=\"14\" fill=\"var(--foreground)\">B</text><path d=\"M93 98 L76 68 L58 68\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"49\" y=\"73\" font-size=\"14\" fill=\"var(--foreground)\" text-anchor=\"end\">C</text><path d=\"M190 92 L220 53 L246 53\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"254\" y=\"58\" font-size=\"14\" fill=\"var(--foreground)\">D</text></svg>"
    }
  },
  {
    "id": "gen-ph",
    "kind": "bar chart",
    "question": "A student measured the rate of an enzyme-controlled reaction at five pH values. The bar chart shows the results.",
    "figure": {
      "id": "fig-ph",
      "type": "html",
      "title": "Enzyme activity and pH",
      "html": "<svg viewBox=\"0 0 320 250\" width=\"100%\" role=\"img\" aria-label=\"Bar chart of enzyme reaction rate at pH values 2, 4, 6, 8 and 10.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><g stroke=\"var(--border-strong)\" stroke-width=\"1\"><line x1=\"58\" y1=\"185\" x2=\"286\" y2=\"185\"/><line x1=\"58\" y1=\"161\" x2=\"286\" y2=\"161\"/><line x1=\"58\" y1=\"137\" x2=\"286\" y2=\"137\"/><line x1=\"58\" y1=\"113\" x2=\"286\" y2=\"113\"/><line x1=\"58\" y1=\"89\" x2=\"286\" y2=\"89\"/><line x1=\"58\" y1=\"65\" x2=\"286\" y2=\"65\"/><line x1=\"58\" y1=\"41\" x2=\"286\" y2=\"41\"/></g><path d=\"M58 41 V185 H286\" fill=\"none\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.8\"/><g font-size=\"12\" fill=\"var(--muted-foreground)\" text-anchor=\"end\"><text x=\"50\" y=\"189\">0</text><text x=\"50\" y=\"165\">2</text><text x=\"50\" y=\"141\">4</text><text x=\"50\" y=\"117\">6</text><text x=\"50\" y=\"93\">8</text><text x=\"50\" y=\"69\">10</text><text x=\"50\" y=\"45\">12</text></g><g fill=\"var(--accent)\"><rect x=\"73\" y=\"173\" width=\"26\" height=\"12\"/><rect x=\"116\" y=\"125\" width=\"26\" height=\"60\"/><rect x=\"159\" y=\"53\" width=\"26\" height=\"132\"/><rect x=\"202\" y=\"101\" width=\"26\" height=\"84\"/><rect x=\"245\" y=\"161\" width=\"26\" height=\"24\"/></g><g font-size=\"13\" fill=\"var(--muted-foreground)\" text-anchor=\"middle\"><text x=\"86\" y=\"204\">2</text><text x=\"129\" y=\"204\">4</text><text x=\"172\" y=\"204\">6</text><text x=\"215\" y=\"204\">8</text><text x=\"258\" y=\"204\">10</text></g><text x=\"172\" y=\"229\" font-size=\"13\" fill=\"var(--foreground)\" text-anchor=\"middle\">pH</text><text x=\"17\" y=\"120\" font-size=\"13\" fill=\"var(--foreground)\" text-anchor=\"middle\" transform=\"rotate(-90 17 120)\">Rate of reaction / cm³ per min</text></svg>"
    }
  },
  {
    "id": "gen-heating",
    "kind": "line graph",
    "question": "The graph shows how the temperature of a pure substance changes as it is heated at a constant rate.",
    "figure": {
      "id": "fig-heating",
      "type": "html",
      "title": "Heating curve",
      "html": "<svg viewBox=\"0 0 320 310\" width=\"100%\" role=\"img\" aria-label=\"Heating curve showing temperature against time, with flat sections P and Q.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><g stroke=\"var(--border-strong)\" stroke-width=\"1\" fill=\"none\"><line x1=\"58\" y1=\"225\" x2=\"292\" y2=\"225\"/><line x1=\"58\" y1=\"195\" x2=\"292\" y2=\"195\"/><line x1=\"58\" y1=\"165\" x2=\"292\" y2=\"165\"/><line x1=\"58\" y1=\"135\" x2=\"292\" y2=\"135\"/><line x1=\"58\" y1=\"105\" x2=\"292\" y2=\"105\"/><line x1=\"58\" y1=\"75\" x2=\"292\" y2=\"75\"/><line x1=\"58\" y1=\"60\" x2=\"292\" y2=\"60\"/><line x1=\"58\" y1=\"45\" x2=\"292\" y2=\"45\"/><line x1=\"58\" y1=\"45\" x2=\"58\" y2=\"225\"/><line x1=\"104.8\" y1=\"45\" x2=\"104.8\" y2=\"225\"/><line x1=\"128.2\" y1=\"45\" x2=\"128.2\" y2=\"225\"/><line x1=\"175\" y1=\"45\" x2=\"175\" y2=\"225\"/><line x1=\"221.8\" y1=\"45\" x2=\"221.8\" y2=\"225\"/><line x1=\"292\" y1=\"45\" x2=\"292\" y2=\"225\"/></g><g stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" fill=\"none\"><line x1=\"58\" y1=\"45\" x2=\"58\" y2=\"225\"/><line x1=\"58\" y1=\"225\" x2=\"292\" y2=\"225\"/><line x1=\"54\" y1=\"225\" x2=\"58\" y2=\"225\"/><line x1=\"54\" y1=\"195\" x2=\"58\" y2=\"195\"/><line x1=\"54\" y1=\"165\" x2=\"58\" y2=\"165\"/><line x1=\"54\" y1=\"135\" x2=\"58\" y2=\"135\"/><line x1=\"54\" y1=\"105\" x2=\"58\" y2=\"105\"/><line x1=\"54\" y1=\"75\" x2=\"58\" y2=\"75\"/><line x1=\"54\" y1=\"60\" x2=\"58\" y2=\"60\"/><line x1=\"54\" y1=\"45\" x2=\"58\" y2=\"45\"/><line x1=\"58\" y1=\"225\" x2=\"58\" y2=\"230\"/><line x1=\"104.8\" y1=\"225\" x2=\"104.8\" y2=\"230\"/><line x1=\"128.2\" y1=\"225\" x2=\"128.2\" y2=\"230\"/><line x1=\"175\" y1=\"225\" x2=\"175\" y2=\"230\"/><line x1=\"221.8\" y1=\"225\" x2=\"221.8\" y2=\"230\"/><line x1=\"292\" y1=\"225\" x2=\"292\" y2=\"230\"/></g><polyline points=\"58,195 104.8,135 175,135 221.8,60 292,60\" fill=\"none\" stroke=\"var(--accent)\" stroke-width=\"2\"/><g fill=\"var(--muted-foreground)\" font-size=\"12\"><text x=\"48\" y=\"229\" text-anchor=\"end\">0</text><text x=\"48\" y=\"199\" text-anchor=\"end\">20</text><text x=\"48\" y=\"169\" text-anchor=\"end\">40</text><text x=\"48\" y=\"139\" text-anchor=\"end\">60</text><text x=\"48\" y=\"109\" text-anchor=\"end\">80</text><text x=\"48\" y=\"79\" text-anchor=\"end\">100</text><text x=\"48\" y=\"64\" text-anchor=\"end\">110</text><text x=\"48\" y=\"49\" text-anchor=\"end\">120</text><text x=\"58\" y=\"246\" text-anchor=\"middle\">0</text><text x=\"104.8\" y=\"246\" text-anchor=\"middle\">2</text><text x=\"128.2\" y=\"246\" text-anchor=\"middle\">3</text><text x=\"175\" y=\"246\" text-anchor=\"middle\">5</text><text x=\"221.8\" y=\"246\" text-anchor=\"middle\">7</text><text x=\"292\" y=\"246\" text-anchor=\"middle\">10</text></g><text x=\"175\" y=\"282\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\">Time / min</text><text x=\"16\" y=\"135\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\" transform=\"rotate(-90 16 135)\">Temperature / °C</text><text x=\"140\" y=\"123\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\">P</text><text x=\"256\" y=\"84\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\">Q</text></svg>"
    }
  },
  {
    "id": "gen-market",
    "kind": "supply and demand",
    "question": "The diagram shows the market for rented housing. The government sets a maximum price at Pmax, below the equilibrium price Pe.",
    "figure": {
      "id": "fig-market",
      "type": "html",
      "title": "Maximum price",
      "html": "<svg viewBox=\"0 0 320 260\" width=\"100%\" role=\"img\" aria-label=\"Supply and demand diagram showing equilibrium and a maximum price below equilibrium.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><defs><marker id=\"arrow\" markerWidth=\"8\" markerHeight=\"8\" refX=\"6\" refY=\"3\" orient=\"auto\"><path d=\"M0,0 L6,3 L0,6\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/></marker></defs><line x1=\"52\" y1=\"198\" x2=\"298\" y2=\"198\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" marker-end=\"url(#arrow)\"/><line x1=\"52\" y1=\"198\" x2=\"52\" y2=\"23\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" marker-end=\"url(#arrow)\"/><text x=\"15\" y=\"112\" transform=\"rotate(-90 15 112)\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">Price</text><text x=\"176\" y=\"254\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">Quantity</text><text x=\"42\" y=\"214\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--muted-foreground)\">O</text><path d=\"M82 165 L272 40\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"2\"/><path d=\"M82 40 L272 165\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"2\"/><text x=\"278\" y=\"42\" font-size=\"14\" fill=\"var(--foreground)\">S</text><text x=\"278\" y=\"168\" font-size=\"14\" fill=\"var(--foreground)\">D</text><line x1=\"52\" y1=\"102\" x2=\"178\" y2=\"102\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\"/><line x1=\"178\" y1=\"102\" x2=\"178\" y2=\"198\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\"/><text x=\"60\" y=\"94\" font-size=\"13\" fill=\"var(--foreground)\">Pe</text><text x=\"178\" y=\"218\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\">Qe</text><line x1=\"52\" y1=\"134\" x2=\"292\" y2=\"134\" stroke=\"var(--accent)\" stroke-width=\"2\"/><text x=\"60\" y=\"126\" font-size=\"13\" fill=\"var(--accent)\">Pmax</text><line x1=\"129\" y1=\"134\" x2=\"129\" y2=\"198\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\"/><line x1=\"226\" y1=\"134\" x2=\"226\" y2=\"198\" stroke=\"var(--muted-foreground)\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\"/><text x=\"129\" y=\"218\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\">Q1</text><text x=\"226\" y=\"218\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\">Q2</text></svg>"
    }
  },
  {
    "id": "gen-triangle",
    "kind": "geometry",
    "question": "The diagram shows triangle ABC, with a right angle at B. AB = 8 cm and BC = 6 cm. Angle x is at A.",
    "figure": {
      "id": "fig-triangle",
      "type": "html",
      "title": "Right-angled triangle",
      "html": "<svg viewBox=\"0 0 320 280\" width=\"100%\" role=\"img\" aria-label=\"Right-angled triangle ABC with AB eight centimetres, BC six centimetres and angle x at A.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><path d=\"M72 230 L252 230 L72 80 Z\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"2\"/><path d=\"M72 212 L90 212 L90 230\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.7\"/><path d=\"M225 230 A27 27 0 0 0 234 209\" fill=\"none\" stroke=\"var(--accent)\" stroke-width=\"2\"/><text x=\"244\" y=\"208\" font-size=\"14\" fill=\"var(--foreground)\">x</text><text x=\"260\" y=\"235\" font-size=\"14\" fill=\"var(--foreground)\">A</text><text x=\"54\" y=\"249\" font-size=\"14\" fill=\"var(--foreground)\">B</text><text x=\"54\" y=\"75\" font-size=\"14\" fill=\"var(--foreground)\">C</text><text x=\"162\" y=\"253\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">8 cm</text><text x=\"42\" y=\"157\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">6 cm</text></svg>"
    }
  },
  {
    "id": "gen-carbon",
    "kind": "cycle",
    "question": "The diagram shows part of the carbon cycle. The arrows labelled 1 to 4 are processes.",
    "figure": {
      "id": "fig-carbon",
      "type": "html",
      "title": "The carbon cycle",
      "html": "<svg viewBox=\"0 0 320 300\" width=\"100%\" role=\"img\" aria-label=\"Four labelled carbon-cycle stores linked by numbered arrows.\" fill=\"currentColor\" style=\"max-width:416px;display:block;margin:0 auto\"><defs><marker id=\"arrow\" markerWidth=\"8\" markerHeight=\"8\" refX=\"6\" refY=\"4\" orient=\"auto\"><path d=\"M0,0 L8,4 L0,8\" fill=\"var(--foreground)\"/></marker></defs><rect x=\"86\" y=\"12\" width=\"148\" height=\"48\" rx=\"2\" fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"160\" y=\"32\" text-anchor=\"middle\" font-size=\"13\" fill=\"var(--foreground)\"><tspan x=\"160\">Carbon dioxide in</tspan><tspan x=\"160\" dy=\"16\">the atmosphere</tspan></text><rect x=\"12\" y=\"112\" width=\"88\" height=\"42\" rx=\"2\" fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"56\" y=\"138\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">Plants</text><rect x=\"220\" y=\"112\" width=\"88\" height=\"42\" rx=\"2\" fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"264\" y=\"138\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">Animals</text><rect x=\"104\" y=\"238\" width=\"112\" height=\"42\" rx=\"2\" fill=\"var(--muted)\" stroke=\"var(--foreground)\" stroke-width=\"1.5\"/><text x=\"160\" y=\"264\" text-anchor=\"middle\" font-size=\"14\" fill=\"var(--foreground)\">Fossil fuels</text><path d=\"M94 60 L68 108\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.8\" marker-end=\"url(#arrow)\"/><text x=\"71\" y=\"79\" font-size=\"14\" fill=\"var(--accent)\">1</text><path d=\"M100 133 L216 133\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.8\" marker-end=\"url(#arrow)\"/><text x=\"157\" y=\"124\" font-size=\"14\" fill=\"var(--accent)\">2</text><path d=\"M264 108 C264 78 230 68 214 60\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.8\" marker-end=\"url(#arrow)\"/><text x=\"248\" y=\"82\" font-size=\"14\" fill=\"var(--accent)\">3</text><path d=\"M192 238 C222 195 222 91 208 60\" fill=\"none\" stroke=\"var(--foreground)\" stroke-width=\"1.8\" marker-end=\"url(#arrow)\"/><text x=\"224\" y=\"208\" font-size=\"14\" fill=\"var(--accent)\">4</text></svg>"
    }
  },
  {
    "id": "gen-table",
    "kind": "table of data",
    "question": "A student timed how long a strip of magnesium took to react with acid at four concentrations. The table shows the results.",
    "figure": {
      "id": "fig-table",
      "type": "html",
      "title": "Reaction results",
      "html": "<table style=\"border-collapse:collapse;width:100%;font-size:14px\"><thead><tr><th style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left;background:var(--muted)\">Concentration of acid / mol per dm³</th><th style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left;background:var(--muted)\">Time to react / s</th></tr></thead><tbody><tr><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">0.5</td><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">120</td></tr><tr><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">1.0</td><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">62</td></tr><tr><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">1.5</td><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">40</td></tr><tr><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">2.0</td><td style=\"border:1px solid var(--border-strong);padding:6px 10px;text-align:left\">29</td></tr></tbody></table>"
    }
  }
];
