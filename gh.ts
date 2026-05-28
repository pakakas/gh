import { $ } from "bun";
import { encode as encodeMacro } from "../src/pap.ts" with { type: 'macro' };
import { mergeHelp } from "../src/help.ts" with { type: 'macro' };
import { encode } from "../src/pap.ts";

const papHelp = encodeMacro(mergeHelp({
  usage: "gh create <repo-name>",
  command_desc: "GitHub management tool for Pakakas ecosystem",
  flag: ["--org", "--public"],
  desc: [
    "Target GitHub organization (default: pakakas)",
    "Make the repository public (default: true)"
  ]
}));

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

if (!GITHUB_TOKEN) {
  console.error("Error: GITHUB_TOKEN environment variable is not set.");
  process.exit(1);
}

export function help(decoder?: (pap: string) => void) {
  if (decoder) decoder(papHelp);
  else process.stdout.write(papHelp + '\n');
}

export async function run(args: string[], decoder?: (pap: string) => void) {
  if (args.includes("-h") || args.includes("--help")) {
    help(decoder);
    return;
  }

  const [command, repoName] = args;

  if (command !== "create" || !repoName) {
    console.error("Error: Usage: gh create <repo-name>");
    process.exit(1);
  }

  const org = "pakakas";
  console.log(`🚀 Creating repository ${org}/${repoName}...`);

  try {
    const response = await fetch(`https://api.github.com/orgs/${org}/repos`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GITHUB_TOKEN}`,
        "Accept": "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "Pakakas-GH-Tool"
      },
      body: JSON.stringify({
        name: repoName,
        private: false,
        has_issues: true,
        has_projects: false,
        has_wiki: false
      })
    });

    const data = await response.json() as any;

    if (!response.ok) {
      if (data.errors && data.errors[0]?.message === "name already exists on this account") {
        console.warn(`⚠️ Repository ${org}/${repoName} already exists.`);
      } else {
        throw new Error(data.message || "Unknown GitHub API error");
      }
    } else {
      console.log(`✅ Repository created: ${data.html_url}`);
    }

    // Now handle local git setup
    const remoteUrl = `https://${GITHUB_TOKEN}@github.com/${org}/${repoName}.git`;
    
    // Check if we are inside the tool directory
    const currentDir = process.cwd();
    if (currentDir.endsWith(repoName)) {
      console.log(`🔗 Configuring local git in ${currentDir}...`);
      await $`git remote remove origin`.quiet().nothrow();
      await $`git remote add origin ${remoteUrl}`;
      await $`git add .`;
      await $`git commit -m "initial commit"`.nothrow();
      await $`git branch -M main`;
      await $`git push -u origin main`;
      console.log(`📤 Pushed to origin main.`);
    } else {
      console.log(`💡 Note: Current directory does not match repo name. Skipping local git push.`);
    }

  } catch (e) {
    console.error(`❌ Error: ${(e as Error).message}`);
    process.exit(1);
  }
}

if (import.meta.main) {
  run(process.argv.slice(2));
}
