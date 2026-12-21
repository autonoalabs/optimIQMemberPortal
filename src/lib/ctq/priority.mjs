export function isRequiredQuestion(question) {
  return !question.tier || question.tier === 'must_have';
}
