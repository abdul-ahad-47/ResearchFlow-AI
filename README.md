# ResearchFlow AI

<p align="center">
  <strong>From Research Ideas to Academic Papers — Powered by Collaborative AI Agents.</strong>
</p>

<p align="center">
  A Generative AI-powered multi-agent research assistant designed to simplify academic research, literature discovery, research gap analysis, and academic writing.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-blue" alt="Google Gemini"/>
  <img src="https://img.shields.io/badge/Architecture-Multi--Agent-purple" alt="Multi Agent"/>
  <img src="https://img.shields.io/badge/Frontend-React%2019-61DAFB" alt="React"/>
  <img src="https://img.shields.io/badge/Backend-Express-green" alt="Express"/>
  <img src="https://img.shields.io/badge/Language-TypeScript-blue" alt="TypeScript"/>
</p>

---

## Overview

Academic research requires significant time and effort to discover relevant papers, understand existing studies, identify research gaps, organize findings, and prepare structured academic documents.

**ResearchFlow AI** aims to simplify this process using an intelligent multi-agent architecture.

Instead of depending on a single AI workflow, the application coordinates specialized AI agents through a central Manager Agent. Each agent handles a specific research responsibility, allowing the overall workflow to be divided into smaller, manageable tasks.

The goal is to help students and researchers move from an initial research idea toward a structured academic paper while keeping human review and verification essential.

## Key Features

- **Multi-Agent Research Workflow:** Coordinates specialized agents through a central Manager Agent.
- **AI-Powered Research:** Uses Google Gemini to support research-related tasks.
- **Academic Source Discovery:** Integrates academic discovery services such as OpenAlex, Crossref, and arXiv.
- **Literature Review:** Supports analysis and summarization of existing research.
- **Research Gap Analysis:** Helps identify potential unexplored areas.
- **Academic Writing:** Assists in generating structured research paper sections.
- **Citation Verification:** Includes DOI verification through Crossref.
- **PDF Source Upload:** Supports uploading PDF research material for AI-assisted extraction.
- **Voice Input:** Provides voice-based research topic input.
- **Firebase Integration:** Includes Firebase configuration and Firestore security rules.
- **Research Document Export:** Includes PDF generation functionality.

## How ResearchFlow AI Works

The research workflow is organized around a central Manager Agent.

1. **Research Topic:** The user submits a research topic.
2. **Task Planning:** The Manager Agent organizes the research workflow.
3. **Research Discovery:** Relevant academic sources are collected.
4. **Literature Analysis:** Existing studies are analyzed and summarized.
5. **Gap Identification:** Potential research gaps are identified.
6. **Academic Writing:** Research information is organized into paper sections.
7. **Verification:** Citations and references are checked.
8. **Final Review:** The generated research content is presented for user review.

### Workflow Architecture

```mermaid
flowchart TD
    A["User Research Topic"] --> B["Manager Agent"]

    B --> C["Research Agent"]
    B --> D["Literature Review Agent"]
    B --> E["Gap Analysis Agent"]
    B --> F["Writing Agent"]
    B --> G["Verification Agent"]

    C --> H["Academic Sources"]
    D --> I["Literature Summaries"]
    E --> J["Research Gaps"]
    F --> K["Research Paper Sections"]
    G --> L["Citation Verification"]

    H --> B
    I --> B
    J --> B
    K --> B
    L --> B

    B --> M["Structured Research Output"]
    M --> N["Human Review"]
```

*Conceptual representation of the research workflow.*

## Multi-Agent Architecture

ResearchFlow AI follows a Manager-Agent coordination approach.

| Agent | Responsibility |
|---|---|
| Manager Agent | Plans and coordinates research tasks |
| Research Agent | Discovers relevant academic materials |
| Literature Review Agent | Summarizes and analyzes existing studies |
| Gap Analysis Agent | Identifies potential research gaps |
| Writing Agent | Assists with academic paper generation |
| Verification Agent | Checks citations, references, and factual consistency |

The agents work toward a common research objective, with the Manager Agent coordinating the overall process.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Backend | Node.js, Express |
| Styling | Tailwind CSS |
| AI Integration | Google Gemini API |
| Academic Discovery | OpenAlex, Crossref, arXiv |
| Additional Academic API | Semantic Scholar |
| Authentication and Data Services | Firebase |
| PDF Generation | jsPDF |
| Development Tools | Vite, esbuild, tsx |
| Visual Effects | vGPU, WGSL |

## Academic Research Integrations

ResearchFlow AI includes integrations for academic source discovery and reference verification.

| Service | Purpose |
|---|---|
| Google Gemini | AI-powered research and content generation |
| OpenAlex | Academic literature discovery |
| Crossref | Bibliographic metadata and DOI verification |
| arXiv | Research preprint discovery |
| Semantic Scholar | Additional academic paper discovery |

Some integrations may require additional configuration or API credentials. Availability and usage limits depend on the respective services.

## Project Structure

```text
ResearchFlow-AI/
│
├── fft-ocean/                  # Ocean and visual effect resources
├── liquid-layout/              # Liquid layout resources
├── scripts/                    # Build and preparation scripts
├── server/                     # Server-side modules
├── src/                        # Frontend application source
│
├── .env.example                # Environment variable template
├── DRAFT_firestore.rules       # Draft Firestore security rules
├── firestore.rules             # Firestore security rules
├── firebase-applet-config.json # Firebase app configuration
├── firebase-blueprint.json     # Firebase project configuration
├── index.html                  # Application HTML entry
├── package.json                # Dependencies and scripts
├── server.ts                   # Express server entry point
├── tailwind.config.js          # Tailwind configuration
├── tsconfig.json               # TypeScript configuration
└── README.md                   # Project documentation
```

## Getting Started

Follow these steps to run ResearchFlow AI locally.

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git
- Visual Studio Code
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone https://github.com/abdul-ahad-47/ResearchFlow-AI.git
```

### 2. Navigate to the Project

```bash
cd ResearchFlow-AI
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env.local` file in the project root.

You can use `.env.example` as a reference.

```env
GEMINI_API_KEY=your_gemini_api_key
APP_URL=http://localhost:3000
CONTACT_EMAIL=your_email@example.com
SEMANTIC_SCHOLAR_API_KEY=
```

**Environment variables:**

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Required for Google Gemini API access |
| `APP_URL` | Application base URL |
| `CONTACT_EMAIL` | Optional contact email for academic API polite-pool requests |
| `SEMANTIC_SCHOLAR_API_KEY` | Optional Semantic Scholar API key |

Do not commit `.env.local` or expose API credentials publicly.

### 5. Start the Application

```bash
npm run dev
```

The development command builds the application and starts the Express server.

Open the local URL displayed in your terminal.

### Other Available Commands

```bash
npm run build
```

Build the frontend and prepare the application distribution.

```bash
npm run start
```

Start the application using the existing production build.

```bash
npm run lint
```

Run the TypeScript compiler checks.

## How to Use

1. Open ResearchFlow AI in your browser.
2. Enter your research topic.
3. Submit the topic to initiate the research workflow.
4. Allow the Manager Agent to coordinate the specialized agents.
5. Monitor the research process and agent activities.
6. Review the generated research content.
7. Verify the references and citations.
8. Export the research document if the export option is available.

## Sample Research Topics

You can test ResearchFlow AI using these topics:

1. Impact of Artificial Intelligence on Modern Education.
2. Machine Learning Applications in Healthcare.
3. Cybersecurity Challenges in Cloud Computing.
4. Renewable Energy and Sustainable Development.
5. Applications of Generative AI in Software Engineering.

## Research Paper Structure

The intended academic paper structure includes:

| Section | Description |
|---|---|
| Abstract | Summary of the research |
| Introduction | Research background and objectives |
| Literature Review | Analysis of existing studies |
| Methodology | Research approach and methods |
| Results | Findings, where supported by the research |
| Conclusion | Key findings and future directions |
| References | Sources and citations |

The generated content should be reviewed and validated before academic use.

## Future Enhancements

Potential future improvements include:

- Integration with additional academic databases.
- Improved source credibility assessment.
- Advanced citation and reference validation.
- Enhanced multi-agent coordination.
- More academic export formats.
- Research quality evaluation.
- Improved collaboration and research project management.

## Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.

```bash
git checkout -b feature/your-feature-name
```

3. Make your changes.
4. Test your implementation.
5. Commit your changes.

```bash
git add .
git commit -m "Add: describe your changes"
```

6. Push your branch.

```bash
git push origin feature/your-feature-name
```

7. Open a Pull Request with a clear description of your contribution.

## Security

- Never commit API keys, passwords, or private credentials.
- Keep environment variables in local configuration files.
- Review Firebase security rules before deployment.
- Follow secure practices when handling uploaded documents and user data.

## Disclaimer

ResearchFlow AI is an AI-assisted academic research application. AI-generated content, research findings, citations, and references may contain inaccuracies.

Users should independently verify all sources, check factual claims, and follow their institution's academic integrity requirements before submitting or publishing generated research.

---

<p align="center">
  <strong>ResearchFlow AI</strong><br/>
  Making Academic Research Smarter Through Multi-Agent Artificial Intelligence.
</p>
