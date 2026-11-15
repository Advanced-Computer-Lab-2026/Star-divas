export class AdvisingRulesError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "AdvisingRulesError";
  }
}
