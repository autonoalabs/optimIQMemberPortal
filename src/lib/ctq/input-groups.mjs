export function groupCompositeInputs(comps) {
  const groups = [
    { id: 'competency', title: 'Phase 1: Competencies', codes: ['B1', 'B2'] },
    { id: 'impact', title: 'Phase 2: Work quality and impact', codes: ['C', 'D', 'E'] },
  ];
  const known = new Set(groups.flatMap((group) => group.codes));
  return [
    ...groups.map(({ codes, ...group }) => ({ ...group, comps: comps.filter((c) => codes.includes(c.code)) })),
    { id: 'other', title: 'Other inputs', comps: comps.filter((c) => !known.has(c.code)) },
  ].filter((group) => group.comps.length);
}
