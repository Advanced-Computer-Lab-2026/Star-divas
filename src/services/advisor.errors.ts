export class AdvisorError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "AdvisorError";
  }
}
