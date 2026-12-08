import chalk from "chalk";

export const logger = {
  info: (message: string, ...args: any[]) => {
    console.log(`${chalk.blue("INFO")} ${message}`, ...args);
  },
  debug: (message: string, ...args: any[]) => {
    if (process.env.DEBUG !== "true") return;
    console.log(`${chalk.magenta("DEBUG")} ${message}`, ...args);
  },
  warn: (message: string, ...args: any[]) => {
    console.log(`${chalk.yellow("WARN")} ${message}`, ...args);
  },
  error: (message: string, ...args: any[]) => {
    console.log(`${chalk.red("ERROR")} ${message}`, ...args);
  },
  bot: (message: string, ...args: any[]) => {
    console.log(`${chalk.cyan.bold("BOT")} ${message}`, ...args);
  },
  fatal: (message: string, ...args: any[]) => {
    console.log(`${chalk.red.bold("FATAL")} ${message}`, ...args);
    process.exit(1);
  },
  startup: (message: string, ...args: any[]) => {
    console.log(`${chalk.green.bold("STARTUP")} ${message}`, ...args);
  },
  deploy: (message: string, ...args: any[]) => {
    console.log(`${chalk.green.bold("DEPLOY")} ${message}`, ...args);
  },
  success: (message: string, ...args: any[]) => {
    console.log(`${chalk.green("✓")} ${message}`, ...args);
  }
};