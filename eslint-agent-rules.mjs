export const agentRules = {
    complexity: ['error', 20],
  'no-restricted-syntax': [
    'error',
    {
      selector: 'CatchClause > BlockStatement[body.length=0]',
      message: 'Prazen catch skrije napako. Obravnavaj jo ali jo posreduj naprej.',
    },
    {
      selector:
        "MemberExpression[object.name=/^(test|it|describe)$/][property.name='skip']",
      message: 'Odstrani .skip, da se test ali skupina testov izvede.',
    },
    {
      selector:
        "MemberExpression[object.name=/^(test|it|describe)$/][property.name='only']",
      message: 'Odstrani .only, da se izvede celoten testni sklop.',
    },
  ],
};