export interface ConceptCard {
  id: string;
  term: string;
  shortDef: string;
  example: string;
  scienceNote: string;
}

export const CONCEPTS: ConceptCard[] = [
  {
    id: 'neuron',
    term: 'Umjetni neuron',
    shortDef: 'Mali matematički blok koji prima brojeve, množi ih s težinama, zbraja i šalje jedan broj dalje.',
    example: 'Zamisli ga kao suca u natjecanju: dobije ocjene više elemenata i izračuna konačnu ocjenu.',
    scienceNote: 'Inspiriran je biološkim neuronom, ali nije prava kopija ljudskog mozga — to je jednostavna formula.',
  },
  {
    id: 'weight',
    term: 'Težina (Weight)',
    shortDef: 'Broj na vezi između dva neurona koji govori koliko je taj podatak važan za odluku.',
    example: 'Ako biraš jaknu za izlazak, temperatura ima veliku težinu, a boja ruksaka gotovo nultu.',
    scienceNote: 'Negativna težina smanjuje rezultat — primjerice, "ima sunca" smanjuje vjerojatnost kiše.',
  },
  {
    id: 'activation',
    term: 'Aktivacija',
    shortDef: 'Izlazni broj neurona (obično između 0 i 1) koji pokazuje koliko je neuron "jako reagirao".',
    example: 'Ako je aktivacija 0,92, neuron snažno signalizira "Da, ovo je kruška!"',
    scienceNote: 'Funkcija aktivacije (poput Sigmoida) pretvara bilo koji zbroj u uredan broj između 0 i 1.',
  },
  {
    id: 'data',
    term: 'Podaci za učenje',
    shortDef: 'Primjeri s poznatim odgovorima iz kojih neuronska mreža otkriva uzorke.',
    example: 'Stotine fotografija jabuka i krušaka s oznakama što je što.',
    scienceNote: 'Ako su podaci netočni ili jednostrani, i AI će učiti pogrešne zaključke.',
  },
  {
    id: 'prediction',
    term: 'Predviđanje',
    shortDef: 'Konačni odgovor koji mreža izbaci kada joj damo novi, dosad neviđeni primjer.',
    example: 'Mreža kaže: "Vjerojatnost da će trebati kišobran je 78%."',
    scienceNote: 'To nije mišljenje ni intuicija — to je rezultat množenja i zbrajanja brojeva.',
  },
  {
    id: 'error',
    term: 'Pogreška (Loss)',
    shortDef: 'Broj koji mjeri koliko se predviđanje mreže razlikuje od točnog odgovora.',
    example: 'Ako je točan odgovor 1 (kiša), a mreža kaže 0,2, pogreška je velika.',
    scienceNote: 'Cilj učenja je smanjiti pogrešku na svim primjerima u skupu podataka.',
  },
  {
    id: 'lr',
    term: 'Stopa učenja (Learning rate)',
    shortDef: 'Određuje koliko velike korake mreža radi kada mijenja težine nakon pogreške.',
    example: 'Kao podešavanje glasnoće: premali koraci su spori, a preveliki stalno preskaču idealnu jačinu.',
    scienceNote: 'U stvarnom razvoju AI-ja istraživači pažljivo biraju stopu učenja kako bi učenje bilo stabilno.',
  },
  {
    id: 'hidden',
    term: 'Skriveni sloj',
    shortDef: 'Srednji sloj neurona između ulaza i izlaza koji kombinira jednostavne podatke u složenije uzorke.',
    example: 'Ulaz vidi crte i boje; skriveni sloj spaja ih u "peteljku" i "zakrivljenost".',
    scienceNote: 'Bez skrivenog sloja mreža može povući samo jednu ravnu granicu odluke.',
  },
];

export type QuizQuestion =
  | {
      id: string;
      type: 'multiple-choice';
      prompt: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }
  | {
      id: string;
      type: 'drag-drop';
      prompt: string;
      items: { id: string; label: string }[];
      targets: { id: string; label: string }[];
      correctMapping: Record<string, string>;
      explanation: string;
    }
  | {
      id: string;
      type: 'prediction';
      prompt: string;
      scenario: string;
      inputs: { label: string; value: number }[];
      weights: { label: string; value: number }[];
      bias: number;
      options: string[];
      correctIndex: number;
      explanation: string;
    }
  | {
      id: string;
      type: 'experiment';
      prompt: string;
      inputLabel: string;
      inputValue: number;
      bias: number;
      minWeight: number;
      maxWeight: number;
      initialWeight: number;
      targetMin: number;
      targetMax: number;
      targetHint: string;
      explanation: string;
    };

export const LEVEL_QUIZZES: Record<1 | 2 | 3, QuizQuestion[]> = {
  1: [
    {
      id: 'l1q1',
      type: 'multiple-choice',
      prompt: 'Koja je uloga ulaznog sloja u umjetnoj neuronskoj mreži?',
      options: [
        'Donosi konačnu odluku mreže i ispisuje odgovor.',
        'Prima sirove podatke (brojeve) i prosljeđuje ih dalje.',
        'Briše netočne podatke iz računala.',
        'Stvara osjećaje kao ljudski mozak.',
      ],
      correctIndex: 1,
      explanation:
        'Točno! Ulazni sloj prima brojeve koji opisuju primjer (npr. težinu, boju ili temperaturu) i šalje ih prema skrivenom sloju.',
    },
    {
      id: 'l1q2',
      type: 'drag-drop',
      prompt: 'Posloži slojeve u pravilan smjer kretanja signala kroz neuronsku mrežu:',
      items: [
        { id: 'hidden', label: 'Skriveni sloj (obrađuje uzorke)' },
        { id: 'output', label: 'Izlazni sloj (daje predviđanje)' },
        { id: 'input', label: 'Ulazni sloj (prima brojeve)' },
      ],
      targets: [
        { id: 'slot1', label: '1. Prvi sloj' },
        { id: 'slot2', label: '2. Srednji sloj' },
        { id: 'slot3', label: '3. Završni sloj' },
      ],
      correctMapping: {
        slot1: 'input',
        slot2: 'hidden',
        slot3: 'output',
      },
      explanation:
        'Informacija uvijek putuje naprijed od ulaznog sloja, kroz jedan ili više skrivenih slojeva, sve do izlaznog sloja.',
    },
    {
      id: 'l1q3',
      type: 'multiple-choice',
      prompt: 'Jesu li umjetne neuronske mreže točna kopija ljudskog mozga?',
      options: [
        'Da, rade potpuno identično kao naš mozak.',
        'Ne, one su matematički modeli tek inspirirani biološkim neuronima.',
        'Da, ali samo kada koriste ljubičaste neurone.',
        'Ne, nemaju nikakve veze s matematikom.',
      ],
      correctIndex: 1,
      explanation:
        'Izvrsno! Umjetne neuronske mreže koriste brojeve i formule. One su tek grubo inspirirane načinom na koji su neuroni u mozgu povezani.',
    },
    {
      id: 'l1q4',
      type: 'prediction',
      prompt: 'Ako neuron dobije jači ulazni signal i veza ima pozitivnu težinu, što će se dogoditi?',
      scenario: 'Ulazni signal raste s 0,2 na 0,9 kroz pozitivnu vezu.',
      inputs: [{ label: 'Ulaz x', value: 0.9 }],
      weights: [{ label: 'Težina w', value: 2.5 }],
      bias: -0.5,
      options: [
        'Aktivacija izlaznog neurona će porasti (blizu 1).',
        'Aktivacija izlaznog neurona će pasti na 0.',
        'Neuron će se automatski obrisati.',
      ],
      correctIndex: 0,
      explanation:
        'Pozitivna težina pojačava pozitivan ulaz: 0,9 × 2,5 − 0,5 = 1,75, što sigmoid pretvara u snažnu aktivaciju od približno 0,85.',
    },
    {
      id: 'l1q5',
      type: 'experiment',
      prompt: 'Eksperiment: Podesi težinu veze tako da aktivacija neurona bude u zelenom rasponu (0,75 – 0,90)!',
      inputLabel: 'Ulazni signal x',
      inputValue: 0.8,
      bias: -0.2,
      minWeight: -3,
      maxWeight: 4,
      initialWeight: 0,
      targetMin: 0.75,
      targetMax: 0.9,
      targetHint: 'Povećaj težinu w sve dok aktivacija ne uđe između 0,75 i 0,90.',
      explanation:
        'Bravo! Povećavanjem težine w pojačao/la si signal prema neuronu. Tako mreža naglašava važna svojstva.',
    },
  ],
  2: [
    {
      id: 'l2q1',
      type: 'multiple-choice',
      prompt: 'Što znači kada veza između dva neurona ima negativnu težinu (npr. −2,4)?',
      options: [
        'Veza je pokvarena i ne radi.',
        'Što je taj ulaz veći, to više smanjuje aktivaciju sljedećeg neurona.',
        'Mreža odbija učiti iz tog primjera.',
        'Neuron postaje sporiji.',
      ],
      correctIndex: 1,
      explanation:
        'Negativna težina djeluje kao kočnica! Primjerice, jako sunce ima negativnu težinu za predviđanje kiše.',
    },
    {
      id: 'l2q2',
      type: 'experiment',
      prompt: 'Eksperiment: Ulaz je "Sunčan dan" (0,9). Podesi težinu za "Kiša" tako da izlaz padne ispod 0,20!',
      inputLabel: 'Jačina sunca x',
      inputValue: 0.9,
      bias: 0.5,
      minWeight: -4,
      maxWeight: 3,
      initialWeight: 1.5,
      targetMin: 0.01,
      targetMax: 0.2,
      targetHint: 'Postavi negativnu težinu w kako bi aktivacija bila između 0,01 i 0,20.',
      explanation:
        'Sjajno! Negativna težina učinkovito smanjuje izlaznu vjerojatnost kad je prisutan suprotan dokaz.',
    },
    {
      id: 'l2q3',
      type: 'prediction',
      prompt: 'Izračunaj kako će mreža procijeniti ovaj primjer:',
      scenario: 'Mreža provjerava hoće li učenik uživati u novoj igri.',
      inputs: [
        { label: 'Volim zagonetke', value: 1.0 },
        { label: 'Težina igre', value: 1.0 },
      ],
      weights: [
        { label: 'w₁ (zagonetke)', value: 2.0 },
        { label: 'w₂ (težina)', value: -2.0 },
      ],
      bias: 0,
      options: [
        'Oko 0,50 (neodlučno — pozitivno i negativno se poništavaju)',
        'Oko 0,98 (sigurno DA)',
        'Oko 0,02 (sigurno NE)',
      ],
      correctIndex: 0,
      explanation:
        'Točno! Zbroj je 1×2 + 1×(−2) + 0 = 0, a sigmoid od 0 je točno 0,50 — potpuno neodlučan rezultat.',
    },
    {
      id: 'l2q4',
      type: 'drag-drop',
      prompt: 'Poveži pojam s njegovim jednostavnim objašnjenjem:',
      items: [
        { id: 'err', label: 'Razlika između predviđanja i točnog odgovora' },
        { id: 'w', label: 'Broj koji govori koliko je ulaz važan' },
        { id: 'data', label: 'Primjeri iz kojih mreža uči uzorke' },
      ],
      targets: [
        { id: 't_w', label: 'Težina (Weight)' },
        { id: 't_data', label: 'Podaci za učenje' },
        { id: 't_err', label: 'Pogreška (Loss)' },
      ],
      correctMapping: {
        t_w: 'w',
        t_data: 'data',
        t_err: 'err',
      },
      explanation:
        'Svaki od ova tri elementa ključan je za učenje: podaci daju primjere, pogreška mjeri promašaj, a težine se mijenjaju kako bi pogreška pala.',
    },
    {
      id: 'l2q5',
      type: 'multiple-choice',
      prompt: 'Kako umjetna inteligencija zapravo "uči"?',
      options: [
        'Čita knjige i razmišlja o smislu svijeta kao čovjek.',
        'Pamti svaku rečenicu i osjeća ponos kad pogodi.',
        'Postupno mijenja matematičke težine kako bi smanjila pogrešku na primjerima.',
        'Čeka da netko ručno napiše sva pravila u kodu.',
      ],
      correctIndex: 2,
      explanation:
        'Upravo tako! AI ne razmišlja niti osjeća — učenje je matematičko podešavanje brojeva (težina i pristranosti) kako bi pogreška bila što manja.',
    },
  ],
  3: [
    {
      id: 'l3q1',
      type: 'multiple-choice',
      prompt: 'Zašto je za dijagonalni (XOR) uzorak u robotičkoj areni bio potreban skriveni sloj?',
      options: [
        'Zato što jedna ravna crta ne može razdvojiti dijagonalne kutove.',
        'Zato što bez skrivenog sloja računalo nema boje.',
        'Samo radi ljepšeg izgleda dijagrama.',
        'Skriveni sloj uopće ne utječe na granicu odluke.',
      ],
      correctIndex: 0,
      explanation:
        'Odlično! Skriveni sloj kombinira više jednostavnih odluka u zakrivljenu ili složenu granicu koja može odvojiti dijagonalne skupine.',
    },
    {
      id: 'l3q2',
      type: 'multiple-choice',
      prompt: 'Što se obično događa ako je stopa učenja (learning rate) prevelika?',
      options: [
        'Mreža uvijek odmah postigne 100% točnosti.',
        'Težine previše "skaču" pa pogreška može rasti ili oscilirati umjesto da pada.',
        'Mreža prestane koristiti podatke za učenje.',
        'Podaci se automatski pretvaraju u slike.',
      ],
      correctIndex: 1,
      explanation:
        'Točno! Preveliki koraci preskaču najbolje rješenje, baš kao kad trčiš prebrzo i stalno prelaziš ciljnu crtu.',
    },
    {
      id: 'l3q3',
      type: 'drag-drop',
      prompt: 'Posloži korake treniranja neuronske mreže pravilnim redoslijedom:',
      items: [
        { id: 'update', label: 'Ažuriranje težina prema pogrešci' },
        { id: 'fwd', label: 'Izračun predviđanja (prolaz naprijed)' },
        { id: 'loss', label: 'Mjerenje pogreške prema točnom odgovoru' },
      ],
      targets: [
        { id: 'step1', label: '1. Korak' },
        { id: 'step2', label: '2. Korak' },
        { id: 'step3', label: '3. Korak' },
      ],
      correctMapping: {
        step1: 'fwd',
        step2: 'loss',
        step3: 'update',
      },
      explanation:
        'To je srce treniranja: prvo mreža predvidi, zatim izmjeri koliko je pogriješila, i napokon malo prilagodi težine!',
    },
    {
      id: 'l3q4',
      type: 'prediction',
      prompt: 'Model je treniran samo na 100% crvenih jabuka i žutih krušaka. Što će se dogoditi ako mu pokažemo zelenu krušku?',
      scenario: 'Ograničenje podataka za učenje.',
      inputs: [{ label: 'Sličnost boji kruške', value: 0.1 }],
      weights: [{ label: 'Naučena težina boje', value: 3.0 }],
      bias: -1.0,
      options: [
        'Mreža može pogriješiti jer se previše oslonila na boju iz ograničenih primjera.',
        'Mreža će sama nazvati voćara i provjeriti.',
        'Mreža je uvijek 100% sigurna na novim vrstama primjera.',
      ],
      correctIndex: 0,
      explanation:
        'Bravo! Ovo je važno ograničenje AI modela: ako podaci za učenje nisu raznoliki, model lošije radi na novim slučajevima.',
    },
    {
      id: 'l3q5',
      type: 'experiment',
      prompt: 'Eksperiment: Podesi težinu za "Vlažnost zraka" kako bi konačna procjena kiše za vlažan dan (0,7) bila između 0,60 i 0,78.',
      inputLabel: 'Vlažnost zraka x',
      inputValue: 0.7,
      bias: -0.6,
      minWeight: -2,
      maxWeight: 4,
      initialWeight: 0,
      targetMin: 0.6,
      targetMax: 0.78,
      targetHint: 'Postavi pozitivnu težinu w tako da aktivacija uđe između 0,60 i 0,78.',
      explanation:
        'Odlično! Čak i bez automatskog treniranja razumiješ kako težina pomiče granicu odluke u željenom smjeru.',
    },
  ],
};

export interface Level1BuildNode {
  id: string;
  label: string;
  description: string;
  correctLayer: 'input' | 'hidden' | 'output';
  funFact: string;
}

export const LEVEL1_NODES: Level1BuildNode[] = [
  {
    id: 'n_temp',
    label: 'Temperatura',
    description: 'Mjeri koliko je toplo vani i pretvara to u broj.',
    correctLayer: 'input',
    funFact: 'Ulazni neuroni su "osjetila" mreže — oni pretvaraju stvarnost u brojeve.',
  },
  {
    id: 'n_clouds',
    label: 'Naoblaka',
    description: 'Broj od 0 (vedro) do 1 (potpuno oblačno).',
    correctLayer: 'input',
    funFact: 'Svako svojstvo koje mreža gleda obično dobije svoj ulazni neuron.',
  },
  {
    id: 'n_h1',
    label: 'Obrada A',
    description: 'Kombinira temperaturu i naoblaku u novi uzorak.',
    correctLayer: 'hidden',
    funFact: 'Skriveni neuroni zovu se "skriveni" jer ih korisnik ne vidi izravno kao ulaz ili odgovor.',
  },
  {
    id: 'n_h2',
    label: 'Obrada B',
    description: 'Traži suprotne kombinacije (npr. hladno + vedro).',
    correctLayer: 'hidden',
    funFact: 'Što je zadatak složeniji, to više skrivenih neurona može pomoći.',
  },
  {
    id: 'n_out',
    label: 'Procjena kiše',
    description: 'Vraća vjerojatnost (0–100%) hoće li pasti kiša.',
    correctLayer: 'output',
    funFact: 'Izlazni sloj prevodi sve izračune natrag u odgovor koji mi razumijemo.',
  },
];

export interface Level2Scenario {
  id: string;
  title: string;
  story: string;
  inputLabels: [string, string];
  examples: {
    label: string;
    inputs: [number, number];
    target: number; // 0 or 1
  }[];
  initialWeights: [number, number];
  initialBias: number;
  hint: string;
}

export const LEVEL2_SCENARIOS: Level2Scenario[] = [
  {
    id: 'jacket',
    title: 'Misija 1: Trebam li ponijeti kišobran?',
    story:
      'Podesi težine za "Naoblaka" i "Sunce" tako da mreža točno predvidi kada treba kišobran (izlaz > 0,70 za kišu, < 0,30 za sunčan dan).',
    inputLabels: ['Naoblaka (oblaci)', 'Sunce (vedrina)'],
    examples: [
      { label: 'Vedro sunce', inputs: [0.1, 0.9], target: 0 },
      { label: 'Crni oblaci', inputs: [0.9, 0.1], target: 1 },
      { label: 'Poluoblačno', inputs: [0.6, 0.4], target: 1 },
      { label: 'Malo oblaka', inputs: [0.2, 0.7], target: 0 },
    ],
    initialWeights: [-1.2, 1.5],
    initialBias: 0.2,
    hint: 'Oblaci trebaju pozitivnu težinu (+), a sunce negativnu težinu (−)!',
  },
  {
    id: 'robot-pet',
    title: 'Misija 2: Hoće li robot-pas lajati od sreće?',
    story:
      'Naš robot-pas voli kada je lopta blizu, a boji se glasne buke. Podesi težine i prag (bias) da smanjiš prosječnu pogrešku ispod 0,15!',
    inputLabels: ['Blizina loptice', 'Glasna buka'],
    examples: [
      { label: 'Loptica i tišina', inputs: [0.9, 0.1], target: 1 },
      { label: 'Samo glasna buka', inputs: [0.1, 0.9], target: 0 },
      { label: 'Loptica + buka', inputs: [0.8, 0.8], target: 0 },
      { label: 'Mala loptica, mir', inputs: [0.6, 0.2], target: 1 },
    ],
    initialWeights: [0.4, 0.8],
    initialBias: 0.5,
    hint: 'Povećaj težinu za lopticu na oko +3,5, a za buku smanji na oko −4,0.',
  },
];
