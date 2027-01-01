import { MigrationInterface, QueryRunner } from 'typeorm';

/** Date de suppression du compte : NULL tant que le compte existe. */
export class AccountDeletion1791000000033 implements MigrationInterface {
  name = 'AccountDeletion1791000000033';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `user` ADD `deleted_at` TIMESTAMP NULL DEFAULT NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `user` DROP COLUMN `deleted_at`');
  }
}
