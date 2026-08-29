const forbidden = ["definitely counterfeit", "seller scammed", "fraud occurred", "legally entitled", "will win"];

export function evidenceSafe(text: string): string {
  const lowered = text.toLowerCase();
  if (forbidden.some((phrase) => lowered.includes(phrase))) {
    return "The available evidence does not establish this allegation.";
  }
  return text;
}

export function isClaimable(status: string, evidenceIds: string[]) {
  return (status === "supported" || status === "partially_supported") && evidenceIds.length > 0;
}

