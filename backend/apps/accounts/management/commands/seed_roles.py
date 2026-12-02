from django.core.management.base import BaseCommand
from django.contrib.auth.models import Group


class Command(BaseCommand):
    help = 'Sistem Rollerini oluşturur.'

    def handle(self, *args, **options):
        roles = ["Sistem Yöneticisi",
                 "Kurum Yöneticisi",
                 "Özel Kalem",
                 "Personel",
                 "Görüntüleyici",]
        for role in roles:
            Group.objects.get_or_create(name=role)
        self.stdout.write(
            self.style.SUCCESS('Roller başarıyla oluşturuldu.')
        )
