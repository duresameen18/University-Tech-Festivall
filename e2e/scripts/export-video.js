/**
 * Converts the recorded demo (WebM) into a WhatsApp-friendly MP4
 * (H.264, yuv420p, fast-start) on the Desktop.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import ffmpeg from "ffmpeg-static";

const resultsDir = new URL("../test-results/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const demoDir = readdirSync(resultsDir).find((name) => name.startsWith("demo-"));
if (!demoDir) throw new Error("No demo recording found. Run `npm run demo` first.");
const video = readdirSync(join(resultsDir, demoDir)).find((name) => name.endsWith(".webm"));
const input = join(resultsDir, demoDir, video);
const desktop = process.platform === "win32"
  ? execFileSync("powershell", ["-NoProfile", "-Command", "[Environment]::GetFolderPath('Desktop')"]).toString().trim()
  : join(homedir(), "Desktop");
const output = join(desktop, "TechFest-P11-Demo.mp4");

execFileSync(ffmpeg, [
  "-y", "-i", input,
  "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-pix_fmt", "yuv420p",
  "-vf", "scale=1280:-2", "-r", "30", "-movflags", "+faststart", "-an",
  output,
], { stdio: "inherit" });

console.log(`\nSaved ${output} (${(statSync(output).size / 1024 / 1024).toFixed(1)} MB)`);
