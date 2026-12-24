/** Every table gets a UUID primary key and timestamps. */
const table = (name, columns) =>
  `CREATE TABLE ${name} (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ${columns.trim()},
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );`;

const run = async (queryInterface, statements) => {
  await queryInterface.sequelize.transaction(async (transaction) => {
    for (const sql of statements) await queryInterface.sequelize.query(sql, { transaction });
  });
};

const drop = (queryInterface, names) =>
  run(queryInterface, names.map((n) => `DROP TABLE IF EXISTS ${n} CASCADE;`));

module.exports = { table, run, drop };
