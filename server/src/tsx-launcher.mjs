// Node 24 on some Windows installations can fail os.userInfo() with ENOMEM.
// tsx uses that call only to choose its temporary directory, so provide the
// equivalent numeric identity before loading tsx. This keeps the workaround
// local to the server runner and does not change application behavior.
if (process.platform === 'win32' && typeof process.geteuid !== 'function') {
  process.geteuid = () => 0;
}

await import('tsx/esm');
await import('./index.ts');
