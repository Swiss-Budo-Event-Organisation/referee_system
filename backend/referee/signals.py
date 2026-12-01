from django.db.models.signals import post_delete
from django.dispatch import receiver

from helper.models import Address

from .models import Referee


@receiver(post_delete, sender=Referee)
def delete_personal_address(sender, instance, **kwargs):
    if instance.address_id is not None:
        Address.objects.delete_unused(instance.address_id)
