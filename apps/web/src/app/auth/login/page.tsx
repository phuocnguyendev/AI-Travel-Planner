'use client';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useLogin } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Input } from '@/components/form';
import { Button } from '@/components/ui/button';

const schema = yup.object({
  email: yup
    .string()
    .required('Vui lòng nhập email')
    .email('Email không hợp lệ'),
  password: yup
    .string()
    .required('Vui lòng nhập mật khẩu')
    .min(8, 'Mật khẩu tối thiểu 8 ký tự'),
});

type LoginForm = yup.InferType<typeof schema>;

export default function LoginPage() {
  const login = useLogin();
  const router = useRouter();

  const { control, handleSubmit } = useForm<LoginForm>({
    resolver: yupResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginForm) => {
    await login.mutateAsync(data);
    router.push('/');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="bg-white rounded-2xl shadow-sm p-8 w-full max-w-md">
        <h1 className="text-2xl font-bold text-slate-800 mb-1">Đăng nhập</h1>
        <p className="text-slate-400 mb-8">Chào mừng bạn trở lại!</p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div className="flex flex-col">
            <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
              Email <span className="text-red-500">*</span>
            </label>
            <Input
              control={control}
              name="email"
              type="email"
              placeholder="you@example.com"
              permissionAction="Update"
            />
          </div>

          <div className="flex flex-col">
            <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
              Mật khẩu <span className="text-red-500">*</span>
            </label>
            <Input
              control={control}
              name="password"
              type="password"
              placeholder="••••••••"
              permissionAction="Update"
            />
          </div>

          {login.error && (
            <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              Email hoặc mật khẩu không đúng
            </p>
          )}

          <Button
            type="submit"
            loading={login.isPending}
            className="w-full !py-3 !h-auto !rounded-xl"
          >
            Đăng nhập
          </Button>
        </form>

        <p className="text-center text-slate-500 text-sm mt-6">
          Chưa có tài khoản?{' '}
          <Link href="/auth/register" className="text-sky-600 font-medium hover:underline">
            Đăng ký
          </Link>
        </p>
      </div>
    </div>
  );
}
