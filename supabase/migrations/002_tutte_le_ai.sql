-- TrAIce Gestionale: risultati di tutte le AI, non solo ChatGPT, Perplexity e Gemini.
-- Le analisi gratuite e i resoconti settimanali (fatti a mano o da Grok) arrivano anche da Grok, Claude,
-- Copilot, DeepSeek e Mistral: il database li deve accettare.
alter table results drop constraint if exists results_engine_check;
alter table results add constraint results_engine_check
  check (engine in ('chatgpt', 'perplexity', 'gemini', 'grok', 'claude', 'copilot', 'deepseek', 'mistral'));

-- Da dove arriva un giro: 'api' (monitoraggio automatico), 'analisi' (analisi gratuita), 'resoconto' (risposte incollate)
alter table runs add column if not exists kind text not null default 'api';
alter table runs add column if not exists note text;
