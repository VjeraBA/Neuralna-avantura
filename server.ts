import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(res: express.Response, err: unknown, fallbackMessage: string) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('MISSING_GEMINI_API_KEY')) {
    return res.status(503).json({
      error:
        'AI savjetnik trenutno nije povezan jer nedostaje API ključ poslužitelja. Ostatak igre radi potpuno normalno!',
    });
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'Previše zahtjeva prema AI savjetniku u kratkom vremenu. Pokušaj ponovno za nekoliko sekundi.',
    });
  }
  if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return res.status(403).json({
      error: 'API ključ nije valjan ili nema dopuštenje. Provjeri postavke u Settings > Secrets.',
    });
  }
  console.error('[AI endpoint error]', err);
  return res.status(500).json({ error: fallbackMessage });
}

const MENTOR_SYSTEM_INSTRUCTION = `Ti si ljubazan, znatiželjan i znanstveno točan mentor u futurističkom laboratoriju edukativne igre "Neuralna avantura: Otkrij kako AI uči!".
Tvoja publika su učenici od 12 do 15 godina (7. i 8. razred osnovne škole u Hrvatskoj).

OBAVEZNA PRAVILA:
1. Piši ISKLJUČIVO prirodnim, gramatički točnim hrvatskim jezikom (hr-HR).
2. Koristi jednostavna objašnjenja i usporedbe iz svakodnevnog života. Izbjegavaj nepotreban žargon.
3. Budi kratak i jasan (najviše 3–5 rečenica, osim ako učenik izričito traži više detalja).
4. Znanstvena točnost: uvijek imaj na umu i po potrebi jasno podsjeti da su umjetne neuronske mreže matematički modeli inspirirani biološkim neuronima, a ne točne kopije ljudskog mozga. AI uči mijenjanjem brojeva (težina), a ne razmišljanjem poput čovjeka.
5. Potiči znatiželju i eksperimentiranje — predloži jednu konkretnu stvar koju učenik može isprobati u laboratoriju!`;

app.post('/api/ai/mentor', async (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const context = typeof req.body?.context === 'string' ? req.body.context.slice(0, 800) : '';

    if (!question || question.length > 500) {
      return res.status(400).json({
        error: 'Upiši kratko pitanje (do 500 znakova) za AI savjetnika.',
      });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: MENTOR_SYSTEM_INSTRUCTION,
      input: context
        ? `Trenutno stanje učenika u laboratoriju: ${context}\n\nPitanje učenika: ${question}`
        : `Pitanje učenika: ${question}`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      return res.status(502).json({ error: 'AI savjetnik nije vratio odgovor. Pokušaj ponovno.' });
    }
    res.json({ answer });
  } catch (err) {
    handleAiError(res, err, 'Došlo je do pogreške pri razgovoru s AI savjetnikom.');
  }
});

app.post('/api/ai/explain-experiment', async (req, res) => {
  try {
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 1200) : '';
    if (!summary) {
      return res.status(400).json({ error: 'Nedostaju podaci eksperimenta za analizu.' });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'Ti si znanstveni mentor za učenike 7. i 8. razreda u Hrvatskoj. Na temelju podataka o eksperimentu s neuronskom mrežom napiši TOČNO 2–3 kratke, ohrabrujuće i jasne rečenice na hrvatskom jeziku: (1) zašto je mreža dala takav rezultat i (2) što učenik može sljedeće promijeniti kako bi eksperiment bio još bolji. Bez Markdown zvjezdica i bez suvišnog žargona.',
      input: summary,
      store: false,
    });

    const explanation = interaction.output_text?.trim();
    if (!explanation) {
      return res.status(502).json({ error: 'Nije moguće dohvatiti AI objašnjenje.' });
    }
    res.json({ explanation });
  } catch (err) {
    handleAiError(res, err, 'Nije moguće generirati objašnjenje eksperimenta.');
  }
});

app.post('/api/ai/certificate-note', async (req, res) => {
  try {
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim().slice(0, 40) : 'Istraživač';
    const score = Number.isFinite(Number(req.body?.score)) ? Number(req.body.score) : 0;
    const badgesCount = Number.isFinite(Number(req.body?.badgesCount)) ? Number(req.body.badgesCount) : 0;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Napiši kratku, toplu i motivirajuću pohvalu na hrvatskom jeziku (2–3 rečenice) za učenika od 12–15 godina koji je završio edukativnu igru "Neuralna avantura: Otkrij kako AI uči!". Dodaj jedan konkretan prijedlog što može dalje istražiti u svijetu umjetne inteligencije. Ne traži osobne podatke. Bez navodnika oko teksta.',
      input: `Nadimak učenika: ${nickname}. Ukupni bodovi: ${score}. Osvojene značke: ${badgesCount}/6.`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const note = interaction.output_text?.trim();
    if (!note) {
      return res.status(502).json({ error: 'Nije moguće stvoriti AI pohvalu.' });
    }
    res.json({ note });
  } catch (err) {
    handleAiError(res, err, 'Nije moguće stvoriti personaliziranu poruku.');
  }
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    // Serve a WebSocket-free /@vite/client in dev middleware mode because HMR is disabled
    // in the preview environment and Vite 8 otherwise opens a failing ws://localhost:24678 socket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Neuralna avantura poslužitelj pokrenut na http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
