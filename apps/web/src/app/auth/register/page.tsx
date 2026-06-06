'use client';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useRegister } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Input } from '@/components/form';
import { Button } from '@/components/ui/button';

const schema = yup.object({
  name: yup
    .string()
    .required('Vui lòng nhập họ tên')
    .min(2, 'Họ tên tối thiểu 2 ký tự'),
  email: yup
    .string()
    .required('Vui lòng nhập email')
    .email('Email không hợp lệ'),
  password: yup
    .string()
    .required('Vui lòng nhập mật khẩu')
    .min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  confirmPassword: yup
    .string()
    .required('Vui lòng xác nhận mật khẩu')
    .oneOf([yup.ref('password')], 'Mật khẩu không khớp'),
});

type RegisterForm = yup.InferType<typeof schema>;

export default function RegisterPage() {
  const register = useRegister();
  const router = useRouter();

  const { control, handleSubmit } = useForm<RegisterForm>({
    resolver: yupResolver(schema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: RegisterForm) => {
    await register.mutateAsync({ name: data.name, email: data.email, password: data.password });
    router.push('/');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="bg-white rounded-2xl shadow-sm p-8 w-full max-w-md">
        <h1 className="text-2xl font-bold text-slate-800 mb-1">Tạo tài khoản</h1>
        <p className="text-slate-400 mb-8">Bắt đầu hành trình khám phá Việt Nam</p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div className="flex flex-col">
            <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
              Họ tên <span className="text-red-500">*</span>
            </label>
            <Input
              control={control}
              name="name"
              placeholder="Nguyễn Văn A"
              permissionAction="Create"
            />
          </div>

          <div className="flex flex-col">
            <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
              Email <span className="text-red-500">*</span>
            </label>
            <Input
              control={control}
              name="email"
              type="email"
              placeholder="you@example.com"
              permissionAction="Create"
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
              placeholder="Tối thiểu 8 ký tự"
              permissionAction="Create"
            />
          </div>

          <div className="flex flex-col">
            <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
              Xác nhận mật khẩu <span className="text-red-500">*</span>
            </label>
            <Input
              control={control}
              name="confirmPassword"
              type="password"
              placeholder="Nhập lại mật khẩu"
              permissionAction="Create"
            />
          </div>

          {register.error && (
            <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              Email này đã được đăng ký
            </p>
          )}

          <Button
            type="submit"
            loading={register.isPending}
            className="w-full !py-3 !h-auto !rounded-xl"
          >
            Đăng ký
          </Button>
        </form>

        <p className="text-center text-slate-500 text-sm mt-6">
          Đã có tài khoản?{' '}
          <Link href="/auth/login" className="text-sky-600 font-medium hover:underline">
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
