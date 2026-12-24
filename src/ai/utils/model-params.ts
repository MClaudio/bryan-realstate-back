/** Modelos de razonamiento: gpt-5 en adelante y la serie o. */
const isReasoningModel = (model: string) => /^(gpt-[5-9]|o\d)/i.test(model);

type SamplingParams =
  | { temperature: number }
  | { reasoning_effort: 'none'; temperature: number }
  | { reasoning_effort: 'low' };

/**
 * Parámetros de muestreo que acepta cada modelo en Chat Completions.
 * GPT-6 razona por defecto y, si razona, responde 400 cuando se le envía `temperature`. Por eso:
 * - 'none' (tareas acotadas): sin razonar y con `temperature`.
 * - 'low' (el auditor): razona poco y sin `temperature`.
 */
export function samplingParams(
  model: string,
  temperature: number,
  effort: 'none' | 'low' = 'none',
): SamplingParams {
  if (!isReasoningModel(model)) return { temperature };
  return effort === 'low'
    ? { reasoning_effort: 'low' }
    : { reasoning_effort: 'none', temperature };
}
