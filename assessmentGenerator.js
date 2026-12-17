const aptitudeQuestionBank = [
  { text: 'A team completes 120 tasks in 6 days at a steady rate. How many tasks does it complete per day?', options: ['15', '20', '24', '30'], answer: 1 },
  { text: 'A product priced at 1,500 is discounted by 20%. What is its sale price?', options: ['1,050', '1,150', '1,200', '1,250'], answer: 2 },
  { text: 'The ratio of two quantities is 3:5 and their total is 64. What is the smaller quantity?', options: ['18', '24', '32', '40'], answer: 1 },
  { text: 'What number comes next in the sequence 2, 6, 12, 20, 30?', options: ['36', '40', '42', '44'], answer: 2 },
  { text: 'The average of four numbers is 15. What is the new average after adding 20?', options: ['15', '16', '17', '18'], answer: 1 },
  { text: 'Five machines make five parts in five minutes. At the same rate, how long do 100 machines take to make 100 parts?', options: ['5 minutes', '20 minutes', '100 minutes', '500 minutes'], answer: 0 },
  { text: 'All analysts are graduates. Some graduates are designers. Which statement must be true?', options: ['All designers are analysts', 'Some analysts are designers', 'All analysts are graduates', 'No graduates are analysts'], answer: 2 },
  { text: 'A value increases from 80 to 100. What is the percentage increase?', options: ['20%', '25%', '30%', '40%'], answer: 1 },
  { text: 'A hall has 240 attendees. If 35% are first-year students, how many first-year students are there?', options: ['72', '80', '84', '96'], answer: 2 },
  { text: 'Five printers print 500 pages in 4 minutes. At the same rate, how many pages do 2 printers print in 4 minutes?', options: ['100', '150', '200', '250'], answer: 2 },
  { text: 'A candidate scores 72 out of 90. What percentage is that?', options: ['75%', '80%', '85%', '90%'], answer: 1 },
  { text: 'What number comes next in the sequence 5, 11, 23, 47?', options: ['79', '89', '95', '97'], answer: 2 },
  { text: 'A bag contains 4 red and 6 blue counters. What is the probability of choosing a red counter?', options: ['2/5', '3/5', '2/3', '1/4'], answer: 0 },
];

const interviewQuestionBank = {
  software: [
    'How would you break a large feature into smaller, testable components?',
    'Describe a difficult bug you investigated and how you found its root cause.',
    'How do you decide what should be covered by automated tests?',
    'Tell us about a technical trade-off you made and what you learned from it.',
    'How would you explain an API design decision to a teammate?',
  ],
  data: [
    'How do you check a dataset for missing, duplicated, or inconsistent values?',
    'Describe how you would turn an ambiguous business question into measurable analysis.',
    'How do you communicate an important finding to someone without a data background?',
    'What checks would you make before trusting a surprising result?',
    'Tell us about a time evidence changed your initial conclusion.',
  ],
  business: [
    'How would you identify the right audience for a new product or campaign?',
    'Which metrics would you use to decide whether an initiative is working?',
    'Describe how you would handle a customer or stakeholder with a strong objection.',
    'How do you balance short-term targets with long-term relationships?',
    'Tell us about a time you used feedback to improve an outcome.',
  ],
  general: [
    'How do you prioritize when two important tasks have the same deadline?',
    'Describe a time you had to learn a new skill quickly to finish a task.',
    'What would you do if you realized you might miss a commitment?',
    'Tell us about a time you received feedback and what you changed afterward.',
    'How do you make sure you understand a task before starting it?',
  ],
};

function getRoleCategory(jobTitle = '') {
  const title = jobTitle.toLowerCase();
  if (/\b(data|analyst|analytics|scientist|bi)\b/.test(title)) return 'data';
  if (/\b(marketing|sales|business|account|growth|customer|recruit|hr)\b/.test(title)) return 'business';
  if (/\b(software|developer|engineer|programmer|frontend|backend|full.?stack|devops|qa)\b/.test(title)) return 'software';
  return 'general';
}

function pickRandom(items, count, random = Math.random) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, count);
}

export function generateAptitudeQuestions(_jobTitle = '', random = Math.random) {
  return pickRandom(aptitudeQuestionBank, 5, random).map((question) => ({
    ...question,
    options: [...question.options],
  }));
}

export function generateMockTestQuestions(_jobTitle = '', random = Math.random) {
  return pickRandom(aptitudeQuestionBank, 10, random).map((question) => ({
    ...question,
    options: [...question.options],
  }));
}

export function generateCodingPrompt(jobTitle = '') {
  const role = jobTitle.trim() || 'the advertised role';
  const category = getRoleCategory(role);
  const prompt = category === 'data'
    ? 'Given an array of transaction records with a category string and numeric amount, return an object containing the total amount for each category. Ignore records with a missing or blank category and non-finite amounts. For example, records [{category: "A", amount: 10}, {category: "A", amount: 5}, {category: "B", amount: 3}] should produce {"A": 15, "B": 3}. Explain the time and space complexity and include at least two test cases.'
    : category === 'business'
      ? 'Given an array of customer order amounts and a minimum purchase threshold, return an object with the count and average amount of orders meeting or exceeding the threshold. If no orders qualify, return count 0 and average 0. For example, [10, 20, 30] with threshold 20 should produce {"count": 2, "average": 25}. Include at least two test cases.'
      : 'Given an array of integers and a target value, return the indices of the two distinct elements whose values add up to the target. Assume there is at most one valid pair; return an empty array if none exists. For example, [2, 7, 11, 15] with target 9 should return [0, 1]. Aim for O(n) expected time, explain your approach, and include at least two test cases.';

  return `Generated for: ${role}\n\n${prompt}`;
}

export function generateInterviewQuestions(jobTitle = '', random = Math.random) {
  const role = jobTitle.trim() || 'this role';
  const categoryQuestions = interviewQuestionBank[getRoleCategory(role)];
  const roleQuestions = [
    `Walk us through a project or experience that best prepares you for a ${role} position. What was your contribution?`,
    `What would you focus on during your first 30 days as a ${role}, and how would you know you were making progress?`,
  ];

  return [
    ...roleQuestions,
    ...pickRandom(categoryQuestions, 4, random),
    'What questions would you like to ask the interview panel?',
  ];
}
