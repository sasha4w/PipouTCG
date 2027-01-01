import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './registerdto';

describe('RegisterDto', () => {
  const errorsFor = (username: string) =>
    validate(
      plainToInstance(RegisterDto, {
        username,
        email: 'zoe@test.com',
        password: 'password123',
      }),
    );

  it('accepte un pseudo ordinaire', async () => {
    expect(await errorsFor('zoe')).toHaveLength(0);
  });

  it('refuse le pseudo réservé aux comptes supprimés, avec un message clair', async () => {
    const errors = await errorsFor('joueur supprime #5');
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('username');
    expect(Object.values(errors[0].constraints ?? {})).toEqual([
      'Ce pseudo est réservé',
    ]);
  });
});
