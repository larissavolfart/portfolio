/**
 * Site content: projects, profile details and interface copy in both languages.
 * Edit this file to change what the site says; no other file holds text.
 */

export const projects = [
  {
    id: "celina-flor",
    title: "Celina Flôr",
    image: "assets/images/celina-flor.jpg",
    url: "https://celinaflor.com.br",
    host: "celinaflor.com.br",
    isLive: true,
    year: "2026",
    technologies: ["React", "TypeScript", "Vite"],
    pt: {
      category: "E-commerce",
      description: "Loja virtual de uma marca independente de óculos de sol.",
    },
    en: {
      category: "E-commerce",
      description: "Online store for an independent sunglasses brand.",
    },
  },
  {
    id: "bookbrew",
    title: "Bookbrew",
    image: "assets/images/bookbrew.jpg",
    url: "https://bookbrew.com.br",
    host: "bookbrew.com.br",
    isLive: true,
    year: "2026",
    technologies: ["React", "TypeScript", "Vite", "Books API"],
    pt: {
      category: "Site interativo",
      description:
        "Livraria e cafeteria ilustrada. Livros e cafés ficam em prateleiras por categoria, com dados de API de livros.",
    },
    en: {
      category: "Interactive site",
      description:
        "An illustrated bookshop and café. Books and coffees sit on shelves by category, with data from a books API.",
    },
  },
  {
    id: "open-gallery",
    title: "Open Gallery",
    image: "assets/images/open-gallery.jpg",
    // The gallery has its own language versions, so the link follows the visitor's language.
    url: {
      pt: "https://opengallery.larissavolfart.com.br/pt",
      en: "https://opengallery.larissavolfart.com.br/en",
    },
    host: "opengallery.larissavolfart.com.br",
    isLive: true,
    year: "2026",
    technologies: ["React", "TypeScript", "Museum APIs", "i18n"],
    pt: {
      category: "Galeria de arte",
      description:
        "Galeria de história da arte construída sobre APIs abertas de museus, com linha do tempo por eras, filtro por cultura e versões em português e inglês.",
    },
    en: {
      category: "Art gallery",
      description:
        "An art history gallery built on open museum APIs, with a timeline by era, a culture filter and Portuguese and English versions.",
    },
  },
];

export const profile = {
  name: "Larissa Volfart",
  email: "larissavolfart@gmail.com",
  stack: "React, Next.js, Node.js, NestJS, TypeScript, JavaScript, HTML, CSS",
  links: [
    { label: "LinkedIn", url: "https://www.linkedin.com/in/larissa-volfart-rocha/" },
    { label: "GitHub", url: "https://github.com/larissavolfart" },
  ],
};

/** Interface copy. Elements with data-i18n="key" in index.html are filled from here. */
export const translations = {
  pt: {
    navProjects: "Projetos",
    navAbout: "Sobre",
    role: "Desenvolvedora full stack",
    viewCursor: "Ver",
    back: "Voltar",
    technologies: "Tecnologias",
    visit: "Visitar",
    comingSoon: "Em breve",
    live: "No ar",
    of: "de",
    aboutTitle: "Sobre",
    bio: "Desenvolvo produtos web de ponta a ponta, do banco de dados à interface. Vim da odontologia e da gestão em saúde, e trago de lá a precisão e o cuidado com quem está do outro lado. É assim que construo software.",
    stackLabel: "Stack",
    languagesLabel: "Idiomas",
    languagesValue: "Português nativo · Inglês",
    emailLabel: "E-mail",
    linksLabel: "Redes",
    noWebGL: "Este carrossel precisa de WebGL, que não está disponível neste navegador.",
    switchLanguageLabel: "Switch to English",
  },
  en: {
    navProjects: "Work",
    navAbout: "About",
    role: "Full stack developer",
    viewCursor: "View",
    back: "Back",
    technologies: "Technologies",
    visit: "Visit",
    comingSoon: "Coming soon",
    live: "Live",
    of: "of",
    aboutTitle: "About",
    bio: "I build web products end to end, from the database to the interface. I came to software from dentistry and healthcare management, and brought precision and care for the people who use what I build. That's how I work.",
    stackLabel: "Stack",
    languagesLabel: "Languages",
    languagesValue: "Native Portuguese · English",
    emailLabel: "Email",
    linksLabel: "Elsewhere",
    noWebGL: "This carousel needs WebGL, which is unavailable in this browser.",
    switchLanguageLabel: "Mudar para português",
  },
};
