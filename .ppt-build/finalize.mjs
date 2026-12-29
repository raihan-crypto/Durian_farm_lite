import path from 'node:path';
import {pathToFileURL} from 'node:url';
const skill='/Users/mac/.codex/plugins/cache/openai-primary-runtime/presentations/26.1221.11919/skills/presentations';
const {finalizePresentation}=await import(pathToFileURL(path.join(skill,'container_tools/artifact_tool_utils.mjs')).href);
const root=process.cwd();
const result=await finalizePresentation({
 workspaceDir:root,candidatePath:path.join(root,'.ppt-build/candidate.pptx'),
 finalPath:path.join(root,'output/Teks_Prosedur_Kelas_VIII_Final.pptx'),
 pythonExecutable:'/Users/mac/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3',
 integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),
 layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),
 layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry'],
 explicitTotalSlideCount:22,fontPolicy:{basis:'design',families:['Arial']},verifyArtifactToolImport:true,
 receiptPath:path.join(root,'.ppt-build/validation.json')
});
console.log(JSON.stringify(result).slice(0,1500));
