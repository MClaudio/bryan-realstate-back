import { samplingParams } from './model-params';

describe('samplingParams', () => {
  it('GPT-6 y GPT-5: temperature solo sin razonamiento', () => {
    for (const model of ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-5.4-mini']) {
      expect(samplingParams(model, 0.4)).toEqual({
        reasoning_effort: 'none',
        temperature: 0.4,
      });
      expect(samplingParams(model, 0, 'low')).toEqual({
        reasoning_effort: 'low',
      });
    }
  });

  it('modelos sin razonamiento: solo temperature', () => {
    expect(samplingParams('gpt-4.1-mini', 0, 'low')).toEqual({
      temperature: 0,
    });
  });
});
