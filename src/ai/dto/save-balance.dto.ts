import { IsNumber, Max, Min } from 'class-validator';

export class SaveBalanceDto {
  /** Saldo en USD que muestra platform.openai.com en este momento. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  balanceUsd: number;
}
