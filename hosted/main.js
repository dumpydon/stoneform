import { dotnet } from './_framework/dotnet.js';

const runtime = await dotnet.create();
const { Program } = await runtime.getAssemblyExports('StoneForm.dll');
export default Program;
