import type { PortfolioData } from '../types/portfolio';

export const DEFAULT_AVATAR_URL = '/src/assets/images/savitha-avatar.png';
export const DEFAULT_CV_URL = '/Resume_Savitha_S.pdf';

export const DEFAULT_PORTFOLIO_DATA: PortfolioData = {
  profile: {
    name: 'SAVITHA S',
    title: 'Senior Full-Stack Research Engineer',
    bio: 'Passionate Full-Stack Engineer with 8 years of experience designing scalable web architectures and fluid user experiences. Specialized in React, TypeScript, Node.js, and high-performance system design. Committed to clean, elegant code and intuitive dark themes.',
    avatarUrl: DEFAULT_AVATAR_URL,
    email: 'savitha.hrtech@gmail.com',
    alternateEmail: 'lsavitha.139@gmail.com',
    phone: '+91-9187109818',
    alternatePhone: '+91-7019256214',
    location: 'Bengaluru',
    availabilityText: 'Actively Seeking Opportunities • Bengaluru | Available Immediately',
    heroHeadline: 'Designing Scalable Architectures for Web Ecosystems.',
    heroSubtitle:
      'HR Operations & Technical Talent Acquisition | Frontend & Full Stack Developer (React, Vue, JS, Python, SQL) • Bengaluru | Available Immediately',
    socials: {
      github: 'https://github.com/lsavitha139',
      linkedin: 'https://www.linkedin.com/in/savitha-s-hr-tech/',
      twitter: 'https://twitter.com',
      website: 'https://savithasportfolio.vercel.app',
    },
  },
  experience: [
    {
      id: 'exp-1',
      company: 'TechSphere Solutions',
      role: 'Senior Software Engineer',
      duration: '2023 - Present',
      description:
        'Leads engineering for the cloud dashboard product, improving application loading speeds by 42% and implementing real-time data visualizers. Mentors mid-level developers and drives code quality across three core teams.',
      skills: ['React', 'TypeScript', 'Node.js', 'Docker', 'AWS', 'GraphQL'],
    },
    {
      id: 'exp-2',
      company: 'Innovate Labs',
      role: 'Full-Stack Developer',
      duration: '2021 - 2023',
      description:
        'Designed robust API architectures with Express and PostgreSQL, reducing latency by 25%. Built interactive client-side features with Framer Motion, enhancing user engagement and overall product design.',
      skills: ['Express', 'PostgreSQL', 'React', 'Redux', 'Tailwind CSS'],
    },
    {
      id: 'exp-3',
      company: 'PixelForge Agency',
      role: 'Frontend Specialist',
      duration: '2019 - 2021',
      description:
        'Created tailored websites and interactive landing pages for high-growth startups. Built reusable component libraries and customized micro-animations, resulting in high customer satisfaction and awards.',
      skills: ['HTML5', 'CSS3', 'JavaScript', 'React', 'Sass', 'Framer Motion'],
    },
  ],
  projects: [
    {
      id: 'proj-1',
      title: 'Nebula Orchestrator',
      description:
        'A highly performant cloud container orchestrator visualizing real-time pod allocations and health telemetry. Built using Vite, Tailwind, Recharts, and Express.',
      imageUrl: '/src/assets/images/project_nebula_orchestrator_1796395009172.jpg',
      liveUrl: '#nebula-demo',
      githubUrl: 'https://github.com',
      technologies: ['React', 'TypeScript', 'Tailwind CSS', 'Recharts', 'Express'],
    },
    {
      id: 'proj-2',
      title: 'Synapse Client CRM',
      description:
        'AI-driven customer relationship platform that auto-segments inboxes and suggests custom reply scripts. Utilizes high-contrast dark themes and robust state management.',
      imageUrl: '/src/assets/images/project_synapse_crm_1796395009810.jpg',
      liveUrl: '#synapse-demo',
      githubUrl: 'https://github.com',
      technologies: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'Gemini API'],
    },
    {
      id: 'proj-3',
      title: 'Lumina Synthesizer',
      description:
        'Sleek browser-based audio synthesizer generating ambient synth loops from visual node patterns. Fully responsive design with canvas animations.',
      imageUrl: '/src/assets/images/project_lumina_synthesizer_1796395009895.jpg',
      liveUrl: '#lumina-demo',
      githubUrl: 'https://github.com',
      technologies: ['React', 'Web Audio API', 'HTML5 Canvas', 'Framer Motion'],
    },
  ],
  skills: [
    { id: 's-1', name: 'React / Next.js', category: 'Frontend', level: 95 },
    { id: 's-2', name: 'TypeScript', category: 'Frontend', level: 92 },
    { id: 's-3', name: 'Tailwind CSS', category: 'Frontend', level: 98 },
    { id: 's-4', name: 'Node.js / Express', category: 'Backend', level: 88 },
    { id: 's-5', name: 'PostgreSQL / SQL', category: 'Backend', level: 85 },
    { id: 's-6', name: 'RESTful & GraphQL APIs', category: 'Backend', level: 90 },
    { id: 's-7', name: 'Docker / Kubernetes', category: 'Tools', level: 78 },
    { id: 's-8', name: 'Git / CI/CD Pipelines', category: 'Tools', level: 89 },
    { id: 's-9', name: 'Problem Solving', category: 'Soft Skills', level: 95 },
    { id: 's-10', name: 'Team Leadership', category: 'Soft Skills', level: 85 },
  ],
  education: [
    {
      id: 'edu-1',
      institution: 'State Tech University',
      degree: 'Bachelor of Science in Computer Science',
      duration: '2015 - 2019',
      description:
        'Graduated with honors. Specialized in Software Engineering and Human-Computer Interaction.',
    },
  ],
  stats: [
    { label: 'Experience', val: '8+ Years' },
    { label: 'Completed Projects', val: '8+ Assets' },
    { label: 'Core Tech Stack', val: '10 Tools' },
    { label: 'Interview Response', val: '< 24 Hours' },
  ],
  gallery: [],
};
