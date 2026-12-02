/**
 * Sample questions for the admin onboarding preview (mock mode): no AI, no
 * request. A Quick 5 for the picked course's family, else a general set.
 * The quick check on the wait screen uses the first three as its ladder.
 */
import type { SubjectFamily } from "../subject-family";

export interface SampleQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: "easy" | "medium" | "hard";
}

const q = (question: string, options: string[], correctIndex: number, explanation: string, difficulty: SampleQuestion["difficulty"]): SampleQuestion => ({ question, options, correctIndex, explanation, difficulty });

const SETS: Partial<Record<SubjectFamily, SampleQuestion[]>> = {
  biology: [
    q("Which organelle is the site of aerobic respiration?", ["Ribosome", "Mitochondrion", "Nucleus", "Cell wall"], 1, "Mitochondria release energy from glucose in aerobic respiration.", "easy"),
    q("Which structure is found in plant cells but not animal cells?", ["Cell membrane", "Cytoplasm", "Chloroplast", "Ribosome"], 2, "Chloroplasts absorb light for photosynthesis; animal cells have none.", "easy"),
    q("What is the main job of ribosomes?", ["Making proteins", "Storing DNA", "Controlling what enters the cell", "Making glucose"], 0, "Ribosomes join amino acids into proteins.", "medium"),
    q("Why do prokaryotic cells have no nucleus?", ["Their DNA is free in the cytoplasm", "They have no DNA", "Their DNA is in the cell wall", "They are always dead"], 0, "Prokaryotes keep a single loop of DNA (and plasmids) in the cytoplasm.", "medium"),
    q("A cell is 25 µm wide and its image is 5 mm wide. What is the magnification?", ["×20", "×125", "×200", "×5000"], 2, "5 mm = 5000 µm; 5000 ÷ 25 = ×200.", "hard"),
  ],
  chemistry: [
    q("What is the relative formula mass of H₂O? (H = 1, O = 16)", ["17", "18", "32", "34"], 1, "2 × 1 + 16 = 18.", "easy"),
    q("How many moles are in 44 g of CO₂? (Mr = 44)", ["0.5", "1", "2", "44"], 1, "moles = mass ÷ Mr = 44 ÷ 44 = 1.", "easy"),
    q("Which bond holds a sodium chloride crystal together?", ["Covalent", "Metallic", "Ionic", "Hydrogen"], 2, "Na⁺ and Cl⁻ ions attract: an ionic lattice.", "medium"),
    q("What is Avogadro's constant?", ["6.02 × 10²³ per mole", "3.00 × 10⁸ per mole", "1.60 × 10⁻¹⁹ per mole", "9.81 per mole"], 0, "One mole holds 6.02 × 10²³ particles.", "medium"),
    q("2H₂ + O₂ → 2H₂O. How many moles of water come from 3 mol of O₂?", ["3", "4", "6", "1.5"], 2, "1 mol O₂ makes 2 mol H₂O, so 3 mol makes 6.", "hard"),
  ],
  physics: [
    q("Which of these is a vector?", ["Speed", "Mass", "Velocity", "Energy"], 2, "Velocity has a size and a direction.", "easy"),
    q("A car travels 100 m in 5 s. What is its average speed?", ["5 m/s", "20 m/s", "50 m/s", "500 m/s"], 1, "speed = distance ÷ time = 100 ÷ 5.", "easy"),
    q("What is the SI unit of force?", ["Joule", "Watt", "Newton", "Pascal"], 2, "1 N accelerates 1 kg at 1 m/s².", "medium"),
    q("A 2 kg mass accelerates at 3 m/s². What is the resultant force?", ["1.5 N", "5 N", "6 N", "9 N"], 2, "F = ma = 2 × 3.", "medium"),
    q("Two forces of 3 N and 4 N act at right angles. What is the resultant?", ["1 N", "5 N", "7 N", "12 N"], 1, "√(3² + 4²) = 5 N.", "hard"),
  ],
  maths: [
    q("What is the derivative of x²?", ["x", "2x", "x³/3", "2"], 1, "Bring the power down and subtract one.", "easy"),
    q("Solve 3x + 5 = 20.", ["x = 3", "x = 5", "x = 15", "x = 25/3"], 1, "3x = 15, so x = 5.", "easy"),
    q("What is the gradient of y = 4x − 7?", ["−7", "4", "7", "−4"], 1, "In y = mx + c the gradient is m.", "medium"),
    q("The mean of 4, 7, 9 and x is 7. What is x?", ["6", "7", "8", "9"], 2, "4 + 7 + 9 + x = 28, so x = 8.", "medium"),
    q("At what x is y = x² − 6x + 1 at its minimum?", ["x = −3", "x = 1", "x = 3", "x = 6"], 2, "dy/dx = 2x − 6 = 0 at x = 3.", "hard"),
  ],
  economics: [
    q("What happens to demand for a normal good when incomes rise?", ["It rises", "It falls", "It stays the same", "It becomes zero"], 0, "Normal goods are bought more as incomes rise.", "easy"),
    q("Which is a factor of production?", ["Money", "Labour", "Profit", "Price"], 1, "Land, labour, capital and enterprise.", "easy"),
    q("Price rises 10% and quantity demanded falls 20%. What is PED?", ["−0.5", "−2", "−10", "−20"], 1, "PED = −20% ÷ 10% = −2: elastic.", "medium"),
    q("What does a maximum price set below equilibrium cause?", ["A surplus", "A shortage", "No change", "Higher prices"], 1, "Demand exceeds supply at the capped price.", "medium"),
    q("Which policy is contractionary fiscal policy?", ["Cutting interest rates", "Raising income tax", "Quantitative easing", "Cutting VAT"], 1, "Higher taxes reduce aggregate demand; interest rates are monetary.", "hard"),
  ],
  history: [
    q("In which year did the Second World War end?", ["1918", "1939", "1945", "1950"], 2, "Germany surrendered in May 1945, Japan in September.", "easy"),
    q("Who was the first President of the United States?", ["Thomas Jefferson", "George Washington", "Abraham Lincoln", "John Adams"], 1, "Washington took office in 1789.", "easy"),
    q("What was the Marshall Plan?", ["US aid to rebuild Europe", "A Soviet blockade", "A NATO treaty", "A UN charter"], 0, "From 1948 the US gave billions to rebuild Western Europe.", "medium"),
    q("Which event began the Cold War's Berlin crisis of 1948?", ["The Berlin Wall", "The Berlin Blockade", "The Yalta Conference", "The Cuban Missile Crisis"], 1, "Stalin cut land routes to West Berlin; the Allies airlifted supplies.", "medium"),
    q("Why did the Treaty of Versailles anger many Germans?", ["It made Germany accept war guilt", "It gave Germany new colonies", "It ended the monarchy in Britain", "It created the EU"], 0, "Article 231, reparations and lost territory were deeply resented.", "hard"),
  ],
  psychology: [
    q("Which approach explains behaviour through learning from the environment?", ["Biological", "Behaviourist", "Psychodynamic", "Humanistic"], 1, "Behaviourists study conditioning.", "easy"),
    q("What is the capacity of short-term memory, according to Miller?", ["2 ± 1 items", "7 ± 2 items", "20 items", "Unlimited"], 1, "Miller (1956): about seven chunks.", "easy"),
    q("What is an independent variable?", ["The variable that is measured", "The variable the researcher changes", "A variable that is kept constant", "An extraneous variable"], 1, "The IV is manipulated; the DV is measured.", "medium"),
    q("Which research method gives the most control?", ["Lab experiment", "Case study", "Naturalistic observation", "Questionnaire"], 0, "Lab experiments control extraneous variables.", "medium"),
    q("What did Milgram's study mainly investigate?", ["Conformity to a majority", "Obedience to authority", "Memory decay", "Attachment types"], 1, "Participants were told to give 'shocks' by an experimenter.", "hard"),
  ],
};

const GENERAL: SampleQuestion[] = [
  q("Which way of revising helps you remember most?", ["Re-reading notes", "Testing yourself", "Highlighting", "Copying notes out"], 1, "Retrieval practice beats re-reading.", "easy"),
  q("When is the best time to review something again?", ["Straight away, many times", "Just before you forget it", "Never", "Only the night before"], 1, "Spaced review, as memory fades, makes it stick.", "easy"),
  q("What should you do with a question you got wrong?", ["Skip it", "Practise it again later", "Delete it", "Read the answer once"], 1, "Mistakes come back until you get them right.", "medium"),
  q("Mixing topics in one session is called…", ["Blocking", "Interleaving", "Cramming", "Chunking"], 1, "Interleaving helps you choose the right method.", "medium"),
  q("Which is the most useful sign that you know a topic?", ["It feels familiar", "You can answer cold questions on it", "You highlighted it", "You read it twice"], 1, "Familiarity is not recall.", "hard"),
];

export function sampleQuestions(family: SubjectFamily): SampleQuestion[] {
  if (family === "science") return SETS.biology!;
  if (family === "business") return SETS.economics!;
  if (family === "society") return SETS.history!;
  return SETS[family] ?? GENERAL;
}
