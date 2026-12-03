from django.contrib import admin

from .models import Task, TaskComment


class TaskCommentInline(admin.TabularInline):
    model = TaskComment
    extra = 0
    readonly_fields = ('created_at',)
    can_delete = True


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('title', 'assigned_to', 'created_by', 'institution',
                    'priority', 'status', 'created_at', 'updated_at')
    list_filter = ('priority', 'status', 'institution')
    search_fields = ('title', 'description',
                     'assigned_to__username', 'created_by__username')
    inlines = [TaskCommentInline]
    readonly_fields = ('created_at', 'updated_at')


@admin.register(TaskComment)
class TaskCommentAdmin(admin.ModelAdmin):
    list_display = ('task', 'author', 'comment', 'created_at')
    list_filter = ('task', 'author')
    search_fields = ('comment',)
    readonly_fields = ('created_at',)
