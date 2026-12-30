# Parity

The engine must behave the same in a browser and as a command-line program. The check drives the same railway in both, then compares a hash of every number the engine reported at every step: speed, position, rotation, brake pressure, signal aspect and distance.

```
npm install --no-save playwright-core
node tests/Parity/compare.mjs
```

It needs the .NET SDK, a built `dist/` and Chrome. Set `CHROME` to the browser's path if it is not found.

The default railways are the test content, so anyone can run it. It does not compare against the released Open Rails application.
