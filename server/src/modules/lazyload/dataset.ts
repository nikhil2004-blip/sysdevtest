/** 5000 synthetic records generated once at boot */
export interface Record {
  id: number;
  name: string;
  value: number;
  tags: string[];
  timestamp: number;
}

const NAMES = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve', 'Frank', 'Grace', 'Hank', 'Iris', 'Jack'];
const TAGS = ['fast', 'slow', 'critical', 'normal', 'cached', 'evicted', 'queued', 'indexed'];

export function generateDataset(size = 5000): Record[] {
  const records: Record[] = [];
  for (let i = 0; i < size; i++) {
    records.push({
      id: i + 1,
      name: `${NAMES[i % NAMES.length]}_${i}`,
      value: Math.round(Math.random() * 10000),
      tags: [TAGS[i % TAGS.length], TAGS[(i + 3) % TAGS.length]],
      timestamp: Date.now() - (size - i) * 1000,
    });
  }
  return records;
}

export const dataset = generateDataset(5000);
