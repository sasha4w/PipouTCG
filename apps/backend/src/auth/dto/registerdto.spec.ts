import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RegisterDto } from './registerdto';

const invalidFields = (body: object) =>
  validateSync(plainToInstance(RegisterDto, body)).map((e) => e.property);

const valid = {
  username: 'john',
  email: 'john@test.com',
  password: '123456',
};

describe('RegisterDto', () => {
  it('retire les espaces autour du pseudo et de l’email', () => {
    const dto = plainToInstance(RegisterDto, {
      ...valid,
      username: '  john ',
      email: ' john@test.com ',
    });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ username: 'john', email: 'john@test.com' });
  });

  it.each(['', '  a  ', 'ab', 'x'.repeat(21), undefined, 12])(
    'refuse le pseudo %p',
    (username) => {
      expect(invalidFields({ ...valid, username })).toEqual(['username']);
    },
  );

  it('refuse un email mal formé et un mot de passe trop court', () => {
    expect(
      invalidFields({ ...valid, email: 'pasunemail', password: '12345' }),
    ).toEqual(['email', 'password']);
  });

  it('refuse le pseudo réservé aux comptes supprimés, avec un message clair', () => {
    const errors = validateSync(
      plainToInstance(RegisterDto, {
        ...valid,
        username: 'joueur supprime #5',
      }),
    );
    expect(errors).toHaveLength(1);
    expect(Object.values(errors[0].constraints ?? {})).toEqual([
      'Ce pseudo est réservé',
    ]);
  });
});
