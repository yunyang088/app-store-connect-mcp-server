import { ArgumentError } from '../utils/index.js';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { existsSync, statSync } from 'fs';

const execFileAsync = promisify(execFile);

export interface ListSchemesArgs {
  projectPath: string;
}

export interface SchemeInfo {
  name: string;
  isShared: boolean;
}

export class XcodeHandlers {
  async listSchemes(args: ListSchemesArgs): Promise<any> {
    const { projectPath } = args;

    if (!projectPath) {
      throw new ArgumentError('Project path is required');
    }

    if (!existsSync(projectPath)) {
      throw new ArgumentError(`Project path does not exist: ${projectPath}`);
    }

    const stats = statSync(projectPath);
    if (!stats.isDirectory()) {
      throw new ArgumentError(`Project path is not a directory: ${projectPath}`);
    }

    const isWorkspace = projectPath.endsWith('.xcworkspace');
    const isProject = projectPath.endsWith('.xcodeproj');

    if (!isWorkspace && !isProject) {
      throw new ArgumentError('Project path must be either a .xcworkspace or .xcodeproj file');
    }

    try {
      const projectOption = isWorkspace ? '-workspace' : '-project';
      const { stdout, stderr } = await execFileAsync('xcodebuild', [projectOption, projectPath, '-list'], {
        timeout: 60_000,
        maxBuffer: 1024 * 1024
      });

      if (stderr && stderr.trim() !== '') {
        console.error('xcodebuild stderr:', stderr);
      }

      const schemes = this.parseXcodebuildOutput(stdout);
      
      return {
        projectPath,
        projectType: isWorkspace ? 'workspace' : 'project',
        schemes,
        totalSchemes: schemes.length
      };
    } catch (error: any) {
      throw new Error(`Failed to list schemes: ${error.message}`);
    }
  }

  private parseXcodebuildOutput(output: string): SchemeInfo[] {
    const lines = output.split('\n');
    const schemes: SchemeInfo[] = [];
    let inSchemesSection = false;

    for (const line of lines) {
      const trimmedLine = line.trim();
      
      if (trimmedLine === 'Schemes:') {
        inSchemesSection = true;
        continue;
      }

      if (inSchemesSection) {
        if (trimmedLine === '' || trimmedLine.startsWith('Build Configurations:') || trimmedLine.startsWith('If no build configuration')) {
          break;
        }

        if (trimmedLine && !trimmedLine.startsWith('Information about project')) {
          // Shared schemes sit at the section's base indentation (4 spaces);
          // deeper-indented entries are not shared. Must inspect the raw
          // line: checking the trimmed line made every scheme "shared".
          const isShared = line.startsWith('    ') && !line.startsWith('        ');
          const schemeName = trimmedLine;
          
          if (schemeName) {
            schemes.push({
              name: schemeName,
              isShared
            });
          }
        }
      }
    }

    return schemes;
  }
}
