from django.contrib.auth.models import Group
from rest_framework.permissions import BasePermission

SYSTEM_ADMIN = "Sistem Yöneticisi"
INSTITUTION_ADMIN = "Kurum Yöneticisi"
INSTITUTION_SYSTEM_ADMIN = "Kurum Sistem Admini"
PRIVATE_SECRETARY = "Özel Kalem"
PERSONNEL = "Personel"
VIEWER = "Görüntüleyici"

APPLICATION_ROLES = (
    SYSTEM_ADMIN,
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    PRIVATE_SECRETARY,
    PERSONNEL,
    VIEWER,
)


def get_application_role(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return SYSTEM_ADMIN

    roles = set(
        user.groups.filter(name__in=APPLICATION_ROLES).values_list(
            "name", flat=True
        )
    )
    if SYSTEM_ADMIN in roles:
        return SYSTEM_ADMIN
    if len(roles) == 1:
        return roles.pop()
    return None


def is_system_admin(user):
    return get_application_role(user) == SYSTEM_ADMIN


def can_manage_contacts(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def can_manage_meetings(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def can_manage_tasks(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def can_manage_agendas(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def can_manage_calls(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def can_manage_institutions(user):
    return is_system_admin(user)


def can_manage_official_notes(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def can_manage_visits(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
        PRIVATE_SECRETARY,
    }


def is_personnel(user):
    return get_application_role(user) == PERSONNEL


def can_manage_users(user):
    return get_application_role(user) in {
        SYSTEM_ADMIN,
        INSTITUTION_ADMIN,
        INSTITUTION_SYSTEM_ADMIN,
    }


def scope_to_institution(queryset, user, lookup):
    role = get_application_role(user)
    if role is None or not user.institution_id:
        return queryset.none()
    return queryset.filter(**{lookup: user.institution_id})


def assign_application_role(user, role):
    if role not in APPLICATION_ROLES:
        raise ValueError(f"Unknown application role: {role}")

    role_groups = Group.objects.filter(name__in=APPLICATION_ROLES)
    user.groups.remove(*role_groups)
    group, _ = Group.objects.get_or_create(name=role)
    user.groups.add(group)


class IsApplicationUser(BasePermission):
    message = "Uygulama rolü veya kurum atamanız bulunmuyor."

    def has_permission(self, request, view):
        role = get_application_role(request.user)
        return role == SYSTEM_ADMIN or (
            role is not None and request.user.institution_id is not None
        )


class CanManageContacts(BasePermission):
    message = "Rehber kayıtlarını değiştirme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_contacts(request.user)


class CanManageMeetings(BasePermission):
    message = "Toplantı kayıtlarını değiştirme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_meetings(request.user)


class CanManageTasks(BasePermission):
    message = "Görev kayıtlarını yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_tasks(request.user)


class CanManageAgendas(BasePermission):
    message = "Ajanda kayıtlarını yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_agendas(request.user)


class CanManageCalls(BasePermission):
    message = "Arama kayıtlarını yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_calls(request.user)


class CanManageInstitutions(BasePermission):
    message = "Kurum kayıtlarını yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_institutions(request.user)


class CanManageOfficialNotes(BasePermission):
    message = "Makam notlarını yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_official_notes(request.user)


class CanManageVisits(BasePermission):
    message = "Ziyaret ve misafir kayıtlarını yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_visits(request.user)


class CanManageUsers(BasePermission):
    message = "Kullanıcıları yönetme yetkiniz yok."

    def has_permission(self, request, view):
        return can_manage_users(request.user)
