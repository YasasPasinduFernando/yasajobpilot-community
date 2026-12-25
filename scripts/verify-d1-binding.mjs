import fs from 'node:fs';
import path from 'node:path';

function parseD1Config(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Config file not found: ${filePath}`);
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  const dbNameMatch = content.match(/database_name\s*=\s*["']([^"']+)["']/);
  const dbIdMatch = content.match(/database_id\s*=\s*["']([^"']+)["']/);
  
  return {
    databaseName: dbNameMatch ? dbNameMatch[1] : null,
    databaseId: dbIdMatch ? dbIdMatch[1] : null,
  };
}

export function verifyD1Bindings(rootPath = process.cwd()) {
  const rootWrangler = path.join(rootPath, 'wrangler.toml');
  const workerWrangler = path.join(rootPath, 'worker', 'wrangler.toml');

  const rootConfig = parseD1Config(rootWrangler);
  const workerConfig = parseD1Config(workerWrangler);

  if (!rootConfig.databaseId || !workerConfig.databaseId) {
    throw new Error('Missing database_id in one of the wrangler configuration files.');
  }

  if (rootConfig.databaseName !== workerConfig.databaseName) {
    throw new Error(
      `Database name mismatch! Root Pages has '${rootConfig.databaseName}' but Worker has '${workerConfig.databaseName}'.`
    );
  }

  if (rootConfig.databaseId !== workerConfig.databaseId) {
    throw new Error(
      `Database ID mismatch! Root Pages has '${rootConfig.databaseId}' but Worker has '${workerConfig.databaseId}'. Both must point to the identical D1 database ID.`
    );
  }

  return {
    success: true,
    databaseName: rootConfig.databaseName,
    databaseId: rootConfig.databaseId,
  };
}

// When executed directly from CLI
if (process.argv[1] && process.argv[1].endsWith('verify-d1-binding.mjs')) {
  try {
    const result = verifyD1Bindings();
    console.log(`✅ D1 binding verification passed! Both Pages and Worker target '${result.databaseName}' (${result.databaseId}).`);
    process.exit(0);
  } catch (err) {
    console.error(`❌ D1 binding verification failed: ${err.message}`);
    process.exit(1);
  }
}
